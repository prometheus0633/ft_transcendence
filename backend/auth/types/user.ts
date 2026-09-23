export interface User {
    id: string;
    email: string;
    name: string | null;
    password_hash: string;
    created_at: Date;
}

export interface CreateUser{
    email: string;
    name: string | null;
    password_hash: string;
}

export interface PublicUser{
    id: string;
    email: string;
    name: string | null;
    created_at: Date;
}