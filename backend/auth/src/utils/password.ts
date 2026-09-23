import bcrypt from 'bcrypt';
import { registry } from 'zod';

const Rounds = 10;

export async function hashPassword(
    password: string
): Promise<string>{
    const passwordHash = await bcrypt.hash(password, Rounds);
    return passwordHash;
}

export async function verifyPassword(
    pssword: string,
    passwordHash: string
): Promise<boolean>{
    const isMatch = await bcrypt.compare(passwordHash, passwordHash);
    return isMatch;
}