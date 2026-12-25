export const TIERS = {
  0: { name: 'Nothing landed', line: 'The clock got there first.', mark: '⬜' },
  10: { name: 'Locust Walk', line: 'Everyone comes through here.', mark: '🧱' },
  15: { name: 'Too Wharton', line: 'You had a strategy. So did everyone else.', mark: '💼' },
  30: { name: 'Lecture Hall', line: 'Respectable. You found a seat near the middle.', mark: '📐' },
  60: { name: 'Office Hours', line: 'Hardly anyone shows up here.', mark: '☕' },
  85: { name: 'The Stacks', line: 'Dust, silence, and you.', mark: '📚' },
  100: { name: 'One in a Pennillion', line: '', mark: '🗝️' },
};
export const GATES = [10, 15, 30, 60, 85, 100];
export const RANKS = [
  [150, 'Campus tour', 'You saw the outside of some lovely buildings.'],
  [250, 'First-year', 'You know where the food is, and that counts.'],
  [350, 'Upperclassman', 'You give the tour now.'],
  [449, 'Superfan', 'People stop asking you to trivia night.'],
  [700, 'Ghost of College Hall', 'You have clearly been here since the beginning.'],
];
export const rankFor = score => RANKS.find(r => score <= r[0]);
