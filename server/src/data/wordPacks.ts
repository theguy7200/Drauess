import type { WordPackId } from '../config/constants.js';

export const WORD_PACKS: Record<WordPackId, string[]> = {
  classic: [
    'airplane', 'anchor', 'apple', 'backpack', 'balloon', 'banana', 'basketball', 'bicycle',
    'binoculars', 'birthday cake', 'blanket', 'bookcase', 'bridge', 'broom', 'bucket',
    'butterfly', 'cactus', 'camera', 'campfire', 'candle', 'castle', 'clock', 'cloud',
    'compass', 'cookie', 'crown', 'diamond', 'dinosaur', 'drum', 'envelope', 'feather',
    'fireworks', 'fishing rod', 'flashlight', 'fountain', 'glasses', 'guitar', 'hammer',
    'helicopter', 'hourglass', 'ice cream', 'island', 'jellyfish', 'keyhole', 'kite',
    'ladder', 'lantern', 'lighthouse', 'magnet', 'mailbox', 'microphone', 'mountain',
    'mushroom', 'notebook', 'octopus', 'paintbrush', 'parachute', 'pencil', 'piano',
    'pirate ship', 'rainbow', 'rocket', 'roller coaster', 'sailboat', 'sandcastle',
    'scissors', 'snowman', 'spaceship', 'submarine', 'sunglasses', 'telescope', 'tent',
    'toothbrush', 'treasure chest', 'treehouse', 'trophy', 'umbrella', 'volcano', 'windmill',
  ],
  animals: [
    'alligator', 'alpaca', 'armadillo', 'bat', 'beaver', 'bee', 'camel', 'chameleon',
    'cheetah', 'crab', 'crocodile', 'dolphin', 'dragonfly', 'eagle', 'elephant',
    'flamingo', 'fox', 'frog', 'giraffe', 'gorilla', 'hamster', 'hedgehog', 'hippopotamus',
    'horse', 'hummingbird', 'kangaroo', 'koala', 'ladybug', 'lion', 'lobster', 'monkey',
    'narwhal', 'ostrich', 'otter', 'owl', 'panda', 'parrot', 'peacock', 'pelican',
    'penguin', 'platypus', 'porcupine', 'rabbit', 'raccoon', 'rhinoceros', 'seahorse',
    'shark', 'sheep', 'sloth', 'snail', 'snake', 'spider', 'squirrel', 'starfish',
    'stingray', 'swan', 'tiger', 'tortoise', 'toucan', 'turtle', 'walrus', 'whale', 'zebra',
  ],
  food: [
    'avocado', 'bacon', 'bagel', 'banana split', 'blueberry', 'bread', 'broccoli',
    'burger', 'burrito', 'carrot', 'cheese', 'cheesecake', 'cherry', 'chocolate',
    'cinnamon roll', 'coconut', 'coffee', 'corn dog', 'croissant', 'cupcake', 'donut',
    'dumpling', 'eggplant', 'french fries', 'fried egg', 'grape', 'hot dog', 'ice cube',
    'lemonade', 'lollipop', 'macaroni', 'mango', 'marshmallows', 'milkshake', 'muffin',
    'nachos', 'noodles', 'omelette', 'onion', 'orange juice', 'pancakes', 'pasta',
    'peach', 'peanut', 'pepperoni', 'pickle', 'pie', 'pineapple', 'pizza', 'popcorn',
    'pretzel', 'pumpkin', 'sandwich', 'spaghetti', 'strawberry', 'sushi', 'taco',
    'teapot', 'toast', 'tomato', 'waffle', 'watermelon',
  ],
  movies: [
    'action hero', 'alien', 'animation', 'audition', 'blockbuster', 'camera crew',
    'clapperboard', 'comedy', 'cowboy', 'detective', 'director', 'dragon', 'drive in',
    'film reel', 'film strip', 'ghost', 'gladiator', 'horror movie', 'jurassic park',
    'karate', 'king kong', 'knight', 'magic wand', 'monster', 'movie ticket', 'mummy',
    'musical', 'ninja', 'oscar trophy', 'pirate', 'popcorn bucket', 'projector',
    'red carpet', 'robot', 'sci fi', 'script', 'spaceship', 'spotlight', 'spy',
    'stage', 'star wars', 'stuntman', 'superhero', 'time machine', 'trailer', 'vampire',
    'villain', 'western', 'wizard', 'zombie',
  ],
  tech: [
    'algorithm', 'antenna', 'astronaut', 'battery', 'binary code', 'black hole',
    'bluetooth', 'browser', 'calculator', 'charging cable', 'circuit board', 'cloud server',
    'computer mouse', 'constellation', 'cpu', 'cybersecurity', 'database', 'dna',
    'drone', 'earbuds', 'eclipse', 'electric car', 'firewall', 'floppy disk', 'galaxy',
    'hard drive', 'headphones', 'hologram', 'keyboard', 'laptop', 'laser', 'lightbulb',
    'magnetism', 'meteor', 'microchip', 'microscope', 'monitor', 'moon', 'orbit',
    'password', 'planet', 'printer', 'qr code', 'radar', 'rocket launch', 'router',
    'satellite', 'smartwatch', 'solar panel', 'space station', 'usb drive', 'vr headset',
    'webcam', 'wifi',
  ],
  gaming: [
    'achievement', 'arcade', 'armor', 'boss fight', 'checkpoint', 'chessboard',
    'controller', 'cooldown', 'crafting table', 'creeper', 'critical hit', 'dice',
    'dungeon', 'esports', 'final boss', 'gamepad', 'game over', 'gemstone', 'glider',
    'gold coin', 'health bar', 'headshot', 'high score', 'inventory', 'joystick',
    'keyboard warrior', 'leaderboard', 'level up', 'loot box', 'magic spell', 'mana potion',
    'maze', 'minigame', 'nintendo', 'noob', 'pacman', 'pixel art', 'platformer',
    'playing cards', 'portal', 'power up', 'puzzle', 'quest', 'racing car', 'respawn',
    'rpg', 'shield', 'skill tree', 'speedrun', 'tetris', 'treasure map', 'xp bar',
  ],
  countries: [
    'australia', 'brazil', 'canada', 'china', 'colosseum', 'desert', 'egypt',
    'eiffel tower', 'france', 'germany', 'great wall', 'greece', 'hollywood sign',
    'iceland', 'india', 'italy', 'japan', 'london', 'machu picchu', 'mexico',
    'mount fuji', 'new york', 'niagara falls', 'norway', 'paris', 'peru', 'pyramid',
    'rome', 'russia', 'safari', 'sahara', 'scotland', 'singapore', 'south korea',
    'spain', 'statue of liberty', 'stonehenge', 'switzerland', 'sydney opera',
    'thailand', 'tokyo', 'toronto', 'venice', 'waterfall',
  ],
  hinglish: [
    'auto rickshaw', 'bhangra', 'bindi', 'biryani', 'bollywood', 'butter chicken',
    'carrom board', 'ceiling fan', 'chai', 'chappal', 'chapati', 'charpai',
    'cricket bat', 'dabba', 'dhol', 'diwali', 'diya', 'dosa', 'filter coffee',
    'garba', 'gilli danda', 'golgappa', 'gulab jamun', 'gully cricket', 'harmonium',
    'holi', 'idli', 'india gate', 'ipl trophy', 'jalebi', 'jhumka', 'jhoola',
    'kachori', 'kulfi', 'kurta', 'ladoo', 'lassi', 'ludo', 'mango lassi',
    'masala chai', 'mehendi', 'modak', 'momos', 'mumbai local', 'namaste', 'paan',
    'pakora', 'paneer tikka', 'pani puri', 'papad', 'pav bhaji', 'peacock feather',
    'pressure cooker', 'rangoli', 'rasgulla', 'roti', 'samosa', 'saree', 'sitar',
    'tabla', 'taj mahal', 'tandoori', 'thali', 'tiffin box', 'train', 'vada pav',
    'wicket',
  ],
};

export function shuffleWords<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildWordPool(
  selectedPacks: readonly WordPackId[],
  customWords: readonly string[],
  customWordsOnly: boolean,
): string[] {
  const seen = new Set<string>();
  const pool: string[] = [];

  const add = (word: string) => {
    const key = word.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    pool.push(word.trim());
  };

  for (const w of customWords) {
    add(w);
  }

  if (!customWordsOnly || pool.length < 3) {
    const packs = selectedPacks.length > 0 ? selectedPacks : (['classic'] as WordPackId[]);
    for (const packId of packs) {
      const list = WORD_PACKS[packId];
      if (list) {
        for (const w of list) {
          add(w);
        }
      }
    }
  }

  return pool;
}
