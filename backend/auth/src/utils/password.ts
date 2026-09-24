import bcrypt from 'bcrypt';

const Rounds = 10;

export async function hashPassword(
    password: string
): Promise<string>{
    const passwordHash = await bcrypt.hash(password, Rounds);
    return passwordHash;
}

export async function verifyPassword(
    password: string,
    passwordHash: string
): Promise<boolean>{
    const isMatch = await bcrypt.compare(password, passwordHash);
    return isMatch;
}