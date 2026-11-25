// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MeridianVersion} from "../src/MeridianVersion.sol";

contract SetupTest is Test {
    function test_toolchain() public pure {
        assertEq(MeridianVersion.VERSION, "0.1.0");
    }
}
