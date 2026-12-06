import { z } from "zod";

export const editProfileSchema = z.object({
    name: z
        .string({ required_error: 'name is required' })
        .trim()
        .nonempty({ message: 'name is required' })
        .min(3, { message: 'name must be at least 3 characters long' })
        .regex(/^[A-Za-z\s]+$/, { message: 'name must contain letters only' }),

    email: z
        .string({ required_error: 'email is required' })
        .trim()
        .nonempty({ message: 'email is required' })
        .email({ message: 'Invalid email format' }),

    phoneNumber: z
        .string({ required_error: 'Phone number is required' })
        .trim()
        .min(1, { message: 'Phone number is required' })
        .regex(/^\+[1-9]\d{7,14}$/, {
            message: 'Enter a valid full phone number, including country code',
        }),
    dob: z
        .string({ required_error: 'date of birth is required' })
        .nonempty({ message: 'date of birth is required' }),
})