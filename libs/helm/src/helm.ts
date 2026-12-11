import { spawnSync } from 'node:child_process';

/** Runs helm with inherited output in `cwd`, throws when it fails. */
export const helm = (args: string[], cwd: string) => {
  console.info('$ helm', ...args);
  const result = spawnSync('helm', args, { stdio: 'inherit', cwd });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`helm ${args.join(' ')} failed with exit code ${result.status}`);
};
