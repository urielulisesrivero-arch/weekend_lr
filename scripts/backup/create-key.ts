import { generateIdentity, identityToRecipient } from "age-encryption";

const privateKey = await generateIdentity();
console.log(`BACKUP_PUBLIC_KEY=${await identityToRecipient(privateKey)}`);
console.log(`BACKUP_PRIVATE_KEY=${privateKey}`);
console.log("Without the private key, nobody can open the backups. Do not put it in GitHub.");
