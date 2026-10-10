import { hash } from "bcryptjs";

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error("Usage: npm run admin:hash -- <password-at-least-12-characters>");
  process.exitCode = 1;
} else {
  console.log(await hash(password, 12));
}
