// To add a tool: create a file exporting {name, aliases?, description, run(args, ctx)}, import it here, add it to the array.
import calculator from './calculator.js';
export default [calculator];
