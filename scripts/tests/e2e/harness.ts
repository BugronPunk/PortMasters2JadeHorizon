import { reportResults } from "../harness";
export { assert, assertEqual } from "../harness";

type Result = { name: string; error?: string };

const results: Result[] = [];
let currentSuite = "";

export function suite(name: string) {
  currentSuite = name;
  console.log(`\n=== ${name} ===`);
}

export async function test(
  name: string,
  fn: () => void | Promise<void>,
): Promise<void> {
  const label = `${currentSuite} :: ${name}`;
  try {
    await fn();
    results.push({ name: label });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name: label, error: (e as Error).message });
    console.log(`  ✗ ${name}`);
    console.log(`      ${(e as Error).message}`);
  }
}

export function summary(): boolean {
  return reportResults(results);
}
