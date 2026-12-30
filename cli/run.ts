/** Runs one piece of learner's code. cli/lab.ts starts this file in a process of its own, which may read
 * this repository, and may not write files or start programs. */
import { readFileSync } from "node:fs";
import { grade, play } from "../src/engine/grade.ts";
import { labById } from "../src/labs/index.ts";

const { id, source, input } = JSON.parse(readFileSync(0, "utf8"));
const lab = labById(id);
if (!lab) throw new Error(`There is no lab called ${id}`);
process.stdout.write(`\n${JSON.stringify(input ? play(lab, source, input) : grade(lab, source))}`);
