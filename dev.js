const path = require("path");
// Ensure node is on PATH for child processes (PostCSS, etc.)
const nodeDir = path.dirname(process.execPath);
process.env.PATH = nodeDir + ":" + (process.env.PATH || "");
process.chdir(__dirname);
process.argv = [process.argv[0], process.argv[1], "dev", "--webpack"];
require("next/dist/bin/next");
