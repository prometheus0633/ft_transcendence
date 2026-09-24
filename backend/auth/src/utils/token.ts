import { TokenPayload } from '../types/auth.js';
import jwt, { SignOptions } from 'jsonwebtoken';

const secret = process.env.JWT_SECRET;

if (!secret) {
    throw new Error("JWT_SECRET is not defined");
}

const JWT_SECRET: string = secret;


export function createAccessToken(
    payload: TokenPayload
): string {
    return jwt.sign(payload, JWT_SECRET, {
        expiresIn: '1h'
    })
}

export function verifyAccessToken(
    token: string
): TokenPayload {
    const decoded = jwt.verify(token, JWT_SECRET);

    if (
        typeof decoded === "string" ||
        typeof decoded.userId !== "string" ||
        typeof decoded.role !== "string"
    ) {
        throw new Error("Invalid token payload");
    }

    return {
        userId: decoded.userId,
        role: decoded.role as TokenPayload["role"]
    };
}