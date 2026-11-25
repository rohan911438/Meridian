// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {ManualOracleAdapter} from "../src/oracle/ManualOracleAdapter.sol";
import {IOracleAdapter} from "../src/interfaces/IOracleAdapter.sol";

contract ManualOracleAdapterTest is Test {
    ManualOracleAdapter oracle;
    address admin = makeAddr("admin");
    address keeper = makeAddr("keeper");
    address rando = makeAddr("rando");
    address usdc = makeAddr("usdc");
    address mxn = makeAddr("mxn");
    address eur = makeAddr("eur");

    function setUp() public {
        oracle = new ManualOracleAdapter(admin, keeper);
        vm.prank(admin);
        oracle.setPeg(usdc, 1e18);
    }

    function test_setPrice_storesAndEmits() public {
        vm.warp(1000);
        vm.prank(keeper);
        vm.expectEmit(true, false, false, true);
        emit ManualOracleAdapter.PriceUpdated(mxn, 0.055e18, 0.00001e18, 1000);
        oracle.setPrice(mxn, 0.055e18, 0.00001e18);

        IOracleAdapter.PriceData memory d = oracle.getPrice(mxn);
        assertEq(d.price, 0.055e18);
        assertEq(d.conf, 0.00001e18);
        assertEq(d.updatedAt, 1000);
        assertTrue(d.marketOpen, "new feeds start open");
        assertTrue(oracle.isSupported(mxn));
    }

    function test_setPrice_onlyKeeper() public {
        bytes32 role = oracle.KEEPER_ROLE();
        vm.prank(rando);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, rando, role)
        );
        oracle.setPrice(mxn, 1e18, 0);
    }

    function test_setPrice_rejectsZeroAndBadConf() public {
        vm.startPrank(keeper);
        vm.expectRevert(ManualOracleAdapter.InvalidPrice.selector);
        oracle.setPrice(mxn, 0, 0);
        vm.expectRevert(ManualOracleAdapter.InvalidPrice.selector);
        oracle.setPrice(mxn, 1e18, 2e18);
        vm.stopPrank();
    }

    function test_setPrices_batch() public {
        address[] memory t = new address[](2);
        uint256[] memory p = new uint256[](2);
        uint256[] memory c = new uint256[](2);
        (t[0], t[1]) = (mxn, eur);
        (p[0], p[1]) = (0.055e18, 1.08e18);
        vm.prank(keeper);
        oracle.setPrices(t, p, c);
        assertEq(oracle.getPrice(eur).price, 1.08e18);
        assertEq(oracle.getPrice(mxn).price, 0.055e18);
    }

    function test_setPrices_lengthMismatch() public {
        vm.prank(keeper);
        vm.expectRevert(ManualOracleAdapter.LengthMismatch.selector);
        oracle.setPrices(new address[](2), new uint256[](1), new uint256[](2));
    }

    function test_marketOpenToggle() public {
        vm.startPrank(keeper);
        oracle.setPrice(mxn, 0.055e18, 0);
        vm.expectEmit(true, false, false, true);
        emit ManualOracleAdapter.MarketStatusChanged(mxn, false);
        oracle.setMarketOpen(mxn, false);
        assertFalse(oracle.getPrice(mxn).marketOpen);
        oracle.setPrice(mxn, 0.056e18, 0);
        assertFalse(oracle.getPrice(mxn).marketOpen, "price push keeps market state");
        vm.stopPrank();
    }

    function test_setMarketOpen_unsupported() public {
        vm.prank(keeper);
        vm.expectRevert(abi.encodeWithSelector(ManualOracleAdapter.UnsupportedToken.selector, mxn));
        oracle.setMarketOpen(mxn, false);
    }

    function test_getPrice_unsupportedReverts() public {
        vm.expectRevert(abi.encodeWithSelector(ManualOracleAdapter.UnsupportedToken.selector, eur));
        oracle.getPrice(eur);
    }

    function test_peg_alwaysFresh() public {
        vm.warp(block.timestamp + 30 days);
        IOracleAdapter.PriceData memory d = oracle.getPrice(usdc);
        assertEq(d.price, 1e18);
        assertEq(d.updatedAt, block.timestamp);
        assertTrue(d.marketOpen);
        assertTrue(oracle.isPegged(usdc));
    }

    function test_setPeg_onlyAdmin() public {
        vm.prank(keeper);
        vm.expectRevert();
        oracle.setPeg(eur, 1e18);
    }

    function test_setPrice_unpegs() public {
        vm.prank(keeper);
        oracle.setPrice(usdc, 0.999e18, 0);
        assertFalse(oracle.isPegged(usdc));
        assertEq(oracle.getPrice(usdc).price, 0.999e18);
    }
}
