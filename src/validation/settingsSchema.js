import { z } from 'zod'

export const DEFAULT_SETTINGS = {
  displayName: 'Tarunika S',
  email: 'tarunika@pulseworks.ai',
  emailNotifications: true,
  compactView: false,
  theme: 'light',
}

export const settingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must contain at least 2 characters.')
    .max(50, 'Display name cannot exceed 50 characters.'),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address.'),
  emailNotifications: z.boolean(),
  compactView: z.boolean(),
  theme: z.enum(['light', 'dark'], {
    errorMap: () => ({ message: 'Choose a valid theme.' }),
  }),
})
