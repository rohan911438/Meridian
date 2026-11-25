// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {RiskDefaults} from "../script/RiskDefaults.sol";

contract RiskConfigTest is Test {
    RiskConfig risk;
    address owner = makeAddr("owner");
    address guardian = makeAddr("guardian");
    address fees = makeAddr("fees");
    address rando = makeAddr("rando");
    address usdc = makeAddr("usdc");
    address eur = makeAddr("eur");
    address mxn = makeAddr("mxn");
    address brl = makeAddr("brl");

    function setUp() public {
        risk = new RiskConfig(owner, fees, guardian);
    }

    function _listDefaults() internal {
        vm.startPrank(owner);
        risk.setAssetConfig(usdc, RiskDefaults.usdc());
        risk.setAssetConfig(eur, RiskDefaults.eur());
        risk.setAssetConfig(mxn, RiskDefaults.mxn());
        risk.setAssetConfig(brl, RiskDefaults.brl());
        vm.stopPrank();
    }

    function test_constructorDefaults() public view {
        RiskConfig.GlobalConfig memory g = risk.globalConfig();
        assertEq(g.maxSpreadBps, 300);
        assertEq(g.protocolShareBps, 1500);
        assertEq(g.feeRecipient, fees);
        assertFalse(g.paused);
        assertEq(risk.guardian(), guardian);
    }

    function test_defaults_listAndWeightsValid() public {
        _listDefaults();
        assertEq(risk.assetCount(), 4);
        assertTrue(risk.weightsValid());
        assertEq(risk.assetConfig(mxn).baseSpreadBps, 10);
        assertEq(risk.assets()[2], mxn);
    }

    function test_updateDoesNotDuplicateListing() public {
        _listDefaults();
        RiskConfig.AssetConfig memory c = RiskDefaults.mxn();
        c.baseSpreadBps = 15;
        vm.prank(owner);
        risk.setAssetConfig(mxn, c);
        assertEq(risk.assetCount(), 4);
        assertEq(risk.assetConfig(mxn).baseSpreadBps, 15);
    }

    function test_onlyOwnerCanSetAsset() public {
        RiskConfig.AssetConfig memory c = RiskDefaults.eur();
        vm.prank(rando);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, rando));
        risk.setAssetConfig(eur, c);
    }

    function test_weightsCannotExceed100pct() public {
        _listDefaults();
        RiskConfig.AssetConfig memory c = RiskDefaults.brl();
        c.targetWeightBps = 1600; // total would be 10_100
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.WeightsExceed.selector, 10_100));
        risk.setAssetConfig(brl, c);
    }

    function test_disabledAssetsExcludedFromWeights() public {
        _listDefaults();
        RiskConfig.AssetConfig memory c = RiskDefaults.brl();
        c.enabled = false;
        vm.prank(owner);
        risk.setAssetConfig(brl, c);
        assertEq(risk.totalTargetWeightBps(), 8500);
        assertFalse(risk.weightsValid());
    }

    function test_assetBounds() public {
        vm.startPrank(owner);
        RiskConfig.AssetConfig memory c = RiskDefaults.eur();

        c.baseSpreadBps = 201;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "baseSpreadBps"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.closedPremiumBps = 501;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "closedPremiumBps"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.maxConfBps = 501;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "maxConfBps"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.maxAgeOpen = 0;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "maxAgeOpen"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.maxAgeClosed = c.maxAgeOpen - 1;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "maxAgeClosed"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.staleKneeAge = c.maxAgeOpen + 1;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "staleKneeAge"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.maxTradeUsdClosed = c.maxTradeUsdOpen + 1;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "maxTradeUsdClosed"));
        risk.setAssetConfig(eur, c);

        c = RiskDefaults.eur();
        c.maxSkewPremiumBps = 301;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "maxSkewPremiumBps"));
        risk.setAssetConfig(eur, c);
        vm.stopPrank();
    }

    function test_globalBounds() public {
        RiskConfig.GlobalConfig memory g = risk.globalConfig();
        vm.startPrank(owner);

        g.maxSpreadBps = 1001;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "maxSpreadBps"));
        risk.setGlobalConfig(g);

        g = risk.globalConfig();
        g.protocolShareBps = 3001;
        vm.expectRevert(abi.encodeWithSelector(RiskConfig.OutOfBounds.selector, "protocolShareBps"));
        risk.setGlobalConfig(g);

        g = risk.globalConfig();
        g.feeRecipient = address(0);
        vm.expectRevert(RiskConfig.ZeroAddress.selector);
        risk.setGlobalConfig(g);

        g = risk.globalConfig();
        g.protocolShareBps = 2000;
        g.paused = true; // ignored
        risk.setGlobalConfig(g);
        assertEq(risk.globalConfig().protocolShareBps, 2000);
        assertFalse(risk.paused());
        vm.stopPrank();
    }

    function test_pause_guardianAndOwner() public {
        vm.prank(guardian);
        risk.pause();
        assertTrue(risk.paused());

        vm.prank(guardian);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, guardian));
        risk.unpause();

        vm.prank(owner);
        risk.unpause();
        assertFalse(risk.paused());

        vm.prank(owner);
        risk.pause();
        assertTrue(risk.paused());
    }

    function test_pause_randoReverts() public {
        vm.prank(rando);
        vm.expectRevert(RiskConfig.NotGuardianOrOwner.selector);
        risk.pause();
    }

    function test_ownershipTwoStep() public {
        vm.prank(owner);
        risk.transferOwnership(rando);
        assertEq(risk.owner(), owner);
        vm.prank(rando);
        risk.acceptOwnership();
        assertEq(risk.owner(), rando);
    }
}
