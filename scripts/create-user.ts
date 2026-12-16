// Create a user account from the command line.
//
//   yarn user:create <email> [--name "Jane Doe"] [--role user|admin]
//   docker compose exec worker node dist/create-user.mjs <email> [--name ...]
//
// Prompts for the role (unless --role is given) and password when run in a
// terminal; otherwise the role defaults to user and the password is read from
// the first line of stdin (e.g. `printf '%s\n' "$PW" | yarn user:create ...`).
import inquirer from 'inquirer';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import type { UserRole } from '@/generated/prisma/enums';
import { prisma } from '@/lib/prisma';
import { createUser } from '@/lib/users';

async function readPassword() {
  if (process.stdin.isTTY) {
    const { password } = await inquirer.prompt<{ password: string }>([
      {
        type: 'password',
        name: 'password',
        message: 'Password:',
        mask: '*'
      },
      {
        type: 'password',
        name: 'confirm',
        message: 'Confirm password:',
        mask: '*',
        validate: (confirm: string, answers?: { password: string }) =>
          confirm === answers?.password || 'Passwords don’t match.'
      }
    ]);
    return password;
  }
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    lines.close();
    return line;
  }
  throw new Error('No password on stdin.');
}

function parseRole(value: string): UserRole | null {
  const role = value.trim().toUpperCase();
  return role === 'USER' || role === 'ADMIN' ? role : null;
}

async function readRole(): Promise<UserRole> {
  if (!process.stdin.isTTY) {
    return 'USER';
  }
  const { role } = await inquirer.prompt<{ role: UserRole }>([
    {
      type: 'list',
      name: 'role',
      message: 'Role:',
      choices: [
        { name: 'user', value: 'USER' },
        { name: 'admin', value: 'ADMIN' }
      ],
      default: 'USER'
    }
  ]);
  return role;
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { name: { type: 'string' }, role: { type: 'string' } }
  });
  const [email] = positionals;
  if (!email || positionals.length > 1) {
    console.error(
      'Usage: create-user <email> [--name "Display Name"] [--role user|admin]'
    );
    return 2;
  }
  const role = values.role === undefined ? null : parseRole(values.role);
  if (values.role !== undefined && !role) {
    console.error('--role must be "user" or "admin".');
    return 2;
  }

  const result = await createUser(
    {
      email,
      name: values.name,
      password: await readPassword()
    },
    role ?? (await readRole())
  );
  if (!result.ok) {
    console.error(result.error);
    return 1;
  }
  console.log(
    `Created ${result.user.role.toLowerCase()} ${result.user.email} (id ${result.user.id}).`
  );
  return 0;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  })
  .then(async (code) => {
    await prisma.$disconnect();
    process.exit(code);
  });
