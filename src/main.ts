import { program } from "./commands/index.js";

const main = () => {
  program.parse(process.argv);
};

main();
