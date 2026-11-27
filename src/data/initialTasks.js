const offsetDate = days => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}
export const initialTasks = [
  { id: 1, title: 'Finalize Q4 product roadmap', description: 'Align milestones and owners with the product team.', priority: 'High', status: 'In progress', dueDate: offsetDate(2), assignee: 'alex@pulseworks.ai', initials: 'AC', color: 'violet' },
  { id: 2, title: 'Review customer onboarding flow', description: 'Collect feedback and identify friction points.', priority: 'Medium', status: 'To do', dueDate: offsetDate(4), assignee: 'maya@pulseworks.ai', initials: 'MK', color: 'orange' },
  { id: 3, title: 'Prepare weekly team update', description: 'Summarize completed work and upcoming priorities.', priority: 'Low', status: 'Done', dueDate: offsetDate(0), assignee: 'sam@pulseworks.ai', initials: 'SJ', color: 'green' },
  { id: 4, title: 'Ship analytics dashboard v2', description: 'Complete final QA and coordinate release notes.', priority: 'High', status: 'In progress', dueDate: offsetDate(6), assignee: 'jordan@pulseworks.ai', initials: 'JL', color: 'blue' },
]
