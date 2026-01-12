import { Command } from "commander";
import { initAction } from "../actions/init/init.action.js";

export const program = new Command();

program
  .name("nodeguard")
  .description("NodeGuard CLI - A tool to protect your Node.js applications")
  .version("1.0.0");

program.command("init").description("Initialize NodeGuard").action(initAction);
