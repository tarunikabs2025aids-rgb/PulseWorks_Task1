import { z } from 'zod'

const today = new Date()
today.setHours(0, 0, 0, 0)

export const taskSchema = z.object({
  title: z.string().trim().min(3, 'Task title must contain at least 3 characters.')
    .max(80, 'Task title cannot exceed 80 characters.'),
  description: z.string().trim().max(300, 'Description cannot exceed 300 characters.').optional().default(''),
  priority: z.enum(['Low', 'Medium', 'High'], { errorMap: () => ({ message: 'Choose a valid priority.' }) }),
  status: z.enum(['To do', 'In progress', 'Done'], { errorMap: () => ({ message: 'Choose a valid status.' }) }),
  dueDate: z.string().min(1, 'Choose a due date.').refine(value => {
    if (!value) return false
    const date = new Date(`${value}T00:00:00`)
    return !Number.isNaN(date.getTime()) && date >= today
  }, 'Due date cannot be in the past.'),
  assignee: z.string().trim().email('Enter a valid assignee email address.')
})
