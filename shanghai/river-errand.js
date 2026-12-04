// A contact, a question, and a first-hand answer can be acquired in
// different scenes. Only make a delivery available when all three exist.
export function ferryErrand(story) {
  if (story.delivered) return 'delivered';
  if (!story.metPassenger) return 'unknown';
  if (!story.askedStaff) return 'inquiry';
  return story.dock === 'done' ? 'deliver' : 'waiting';
}
