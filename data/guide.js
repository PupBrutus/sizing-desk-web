// Longer how-to text for the measuring guide, one entry per measurement key.
//
//   steps      what to do, in order
//   landmarks  points on the body to find first
//   mistakes   what goes wrong (added to the short tip from the measurement dictionary)
//   differs    other definitions of the "same" measurement that give a different number
//   sources    keys into SOURCES below
//   unsourced  true when no official definition was found: the page says so
//
// Based on the research table in docs/MEASURING_REFERENCES.md. Every procedure is
// restated in our own words; no text, photo or figure from the sources is reproduced.
// ISO 8559-1 (the clothing-industry standard) is paid and was not consulted.

export const SOURCES = {
  ansur: { title: "US Army ANSUR II Measurer's Handbook (2011)", url: "https://apps.dtic.mil/sti/pdfs/ADA548497.pdf" },
  nhanes: { title: "CDC NHANES Anthropometry Procedures Manual (2021)", url: "https://wwwn.cdc.gov/nchs/data/nhanes/public/2021/manuals/2021-Anthropometry-Procedures-Manual-508.pdf" },
  nhanes05: { title: "CDC NHANES Anthropometry Procedures Manual (2005)", url: "https://wwwn.cdc.gov/nchs/data/nhanes/public/2005/manuals/BM.pdf" },
  who: { title: "WHO, Waist circumference and waist-hip ratio (2011)", url: "https://iris.who.int/handle/10665/44583" },
  en13402: { title: "EN 13402-1 body dimensions, as summarised by Wikipedia", url: "https://en.wikipedia.org/wiki/EN_13402" },
  brannock: { title: "Brannock Device fitting instructions", url: "https://brannock.com/pages/instructions-fitting-tips" },
  propercloth: { title: "Proper Cloth, dress shirt body measurements", url: "https://propercloth.com/reference/dress-shirt-body-measurements/" },
  ringsize: { title: "ISO 8653 ring sizes, as summarised by Wikipedia", url: "https://en.wikipedia.org/wiki/Ring_size" },
};

// Things every source agrees on. Shown on the guide's start page.
export const COMMON = [
  "Stand upright but not stiff, weight on both feet, head level and looking straight ahead, arms hanging relaxed.",
  "Keep the tape just touching the skin all the way round. It should not dent the body, and it should bridge hollows rather than be pushed into them.",
  "Breathe normally and read the tape at the end of an ordinary breath out. Never hold a deep breath or pull the stomach in.",
  "Check in a mirror that a tape round the body is level across the back. Read it with your eye level with the tape.",
  "The official procedures all assume a second person does the measuring. Back, shoulder and sleeve measurements are not reliable alone.",
];

export const PAGES = {
  height: {
    steps: [
      "Take off shoes and anything in the hair that adds height.",
      "Stand with heels together and your back against a wall: heels, seat, shoulder blades and the back of the head touching it where your shape allows.",
      "Hold the head level, looking straight ahead, and stand tall.",
      "Lower a hard flat object, such as a book, onto the top of the head, pressing the hair flat and keeping it square to the wall. Mark the wall under it.",
      "Step away and measure from the floor to the mark.",
    ],
    landmarks: ["Head level: the ear opening and the bottom of the eye socket are at the same height."],
    mistakes: ["Tilting the chin up or down changes the reading.", "A book held at an angle to the wall reads high."],
    sources: ["ansur", "nhanes", "en13402"],
  },
  weight_kg: {
    steps: ["Weigh without shoes, in light clothing.", "Stand in the middle of the scale with weight on both feet, hands at the sides."],
    sources: ["ansur", "nhanes"],
  },
  head: {
    steps: [
      "Sit or stand with the head level.",
      "Place the tape just above the eyebrows in front.",
      "Pass it just above the tops of the ears and round the part of the back of the head that sticks out most.",
      "Slide the tape up and down a little at the back and keep the largest reading. Pull it firm enough to flatten the hair.",
    ],
    mistakes: ["The tape tilted to one side. It sits higher in front than behind, but must be level from left to right."],
    differs: "Hat makers publish their own charts; no official hat-sizing procedure was found beyond this head girth.",
    sources: ["ansur", "nhanes", "en13402"],
  },
  neck: {
    steps: [
      "Stand with the head level, neither jutting the chin nor tucking it in.",
      "Find the bottom of the Adam's apple (the firm cartilage at the front of the throat) and place the tape just below it.",
      "Take the tape round to the back so that it rests on the bump at the base of the neck. It slopes down slightly from front to back.",
      "Let the tape lie flat on the skin without tightening it. Do not add room: the collar allowance is added for you.",
    ],
    landmarks: [
      "Adam's apple, lower edge: slide a finger down the front of the throat to the small gap under the cartilage.",
      "C7: tip the head forward and feel for the bone that sticks out most at the base of the neck, then lift the head again.",
    ],
    differs: "A tape laid round the very base of the neck, lower down on the shoulders, gives a larger number. That is not the collar measurement.",
    sources: ["ansur", "en13402", "propercloth"],
  },
  shoulder_width: {
    steps: [
      "This needs a helper. Stand relaxed with the arms hanging.",
      "Find the shoulder point on each side: the hard outer edge at the tip of the shoulder, where the flat top of the shoulder turns down into the arm.",
      "Run the tape from one point to the other across the upper back, letting it follow the curve of the back over the base of the neck.",
    ],
    landmarks: ["Shoulder point (acromion): the bony outer edge at the tip of the shoulder, felt with the arm hanging."],
    mistakes: ["Measuring to the outside of the upper arm instead of the bone adds several centimetres.", "Shrugging or rolling the shoulders forward."],
    differs: "Body surveys measure the straight-line distance between the two shoulder points with calipers, which is smaller than this over-the-back tape measurement. Without a helper, measure a shirt that fits well, seam to seam.",
    sources: ["propercloth", "ansur"],
  },
  chest: {
    steps: [
      "Stand with arms hanging relaxed. Do not puff the chest or arch the back.",
      "Pass the tape under the armpits, over the shoulder blades and across the point of the chest or bust that projects furthest forward.",
      "Check in a mirror that the tape is level all the way round.",
      "Breathe normally and read it at the end of an ordinary breath out.",
    ],
    mistakes: ["Pulling the tape tight over soft tissue.", "For a bust measurement, measure over the unpadded bra that will be worn."],
    differs: "The fullest point is not always at nipple level; go by what projects furthest when seen from the side.",
    sources: ["ansur", "en13402", "propercloth"],
  },
  upper_chest: {
    unsourced: true,
    steps: [
      "Stand with arms hanging relaxed.",
      "Place the tape high under the armpits, above the bust: level with the top of a ruler held snug up into the armpit.",
      "Take it straight round the back at the same height and read it after an ordinary breath out.",
    ],
    landmarks: ["Armpit level: hold a ruler level and snug in the armpit, then lower the arm onto it. Its top edge is the level."],
    sources: ["ansur"],
  },
  underbust: {
    steps: [
      "Stand upright with arms relaxed.",
      "Pass the tape round the ribcage directly below the breasts, level all the way round.",
      "Breathe out normally and read it snug, without squeezing.",
    ],
    mistakes: ["The tape riding up at the back."],
    sources: ["en13402"],
  },
  waist_natural: {
    steps: [
      "Stand with feet close together and the stomach relaxed.",
      "Find the narrowest part of the torso. Bending to one side shows it as the crease.",
      "If there is no clear narrowest point, feel for the lowest rib and the top of the hip bone at your side and use the level halfway between them.",
      "Pass the tape round at that level, check it is level across the back, and read it after an ordinary breath out.",
    ],
    landmarks: [
      "Lowest rib: press in at the side of the waist and follow the bottom edge of the ribs.",
      "Top of the hip bone: the highest point of the bony rim you can feel at the side.",
    ],
    mistakes: ["Measuring straight after a large meal."],
    differs: "\"Waist\" means at least five different levels. Health surveys measure at the top of the hip bone or halfway between rib and hip bone; some measure at the navel; shirtmakers often measure the fullest part of the belly. A waist figure from a clinic is usually not this one.",
    sources: ["who", "en13402", "nhanes", "ansur"],
  },
  waist_trouser: {
    unsourced: true,
    steps: [
      "Put on a pair of trousers that sit where you like them, and note the line of the waistband.",
      "Take them off and pass the tape round the body along that line. It often dips a little at the front.",
      "Stomach relaxed; read it after an ordinary breath out.",
    ],
    differs: "This is a wearing position chosen by the wearer, not a point on the body, so no standard defines it. The size on a trouser label is nominal and is usually smaller than this measurement.",
    sources: ["nhanes", "propercloth"],
  },
  high_hip: {
    unsourced: true,
    steps: [
      "Stand upright and feel for the top of the hip bones at your sides.",
      "Pass the tape round the body at that level, keeping it level.",
    ],
    landmarks: ["Top of the hip bone: push in at the side, level, and feel for the highest point of the bony rim."],
    differs: "The name \"high hip\" comes from pattern making and has no official definition. US health surveys measure at this same level and call it waist circumference.",
    sources: ["nhanes", "ansur"],
  },
  hip: {
    steps: [
      "Stand with heels together and weight on both feet.",
      "Turn side-on to a mirror and find the level where the seat sticks out furthest to the rear.",
      "Pass the tape round the hips at that level and check it is level front and back.",
    ],
    mistakes: ["Bunched clothing or full pockets under the tape."],
    differs: "Some definitions say the largest girth round the seat instead. It is usually the same level; with full upper thighs the largest girth can be lower.",
    sources: ["ansur", "nhanes", "who", "en13402"],
  },
  back_length: {
    steps: [
      "This needs a helper. Tie a cord or elastic round the natural waist so the level shows at the back.",
      "Stand with the head level and find the bump at the base of the neck.",
      "Measure from that bump straight down the spine to the cord, letting the tape follow the curve of the back.",
    ],
    landmarks: ["C7: tip the head forward and feel for the bone that sticks out most at the base of the neck, then lift the head again before measuring."],
    mistakes: ["Starting with the head tipped forward moves the starting point."],
    differs: "The US Army survey ends this measurement at navel height, which is lower on most people and gives a longer figure.",
    sources: ["ansur"],
  },
  torso_girth: {
    steps: [
      "This needs a helper. Stand with feet apart to place the tape.",
      "Start at the middle of one shoulder, halfway between the neck and the shoulder tip.",
      "Take the tape down the front over the fullest part of the chest, through the legs, and up the back over the fullest part of the seat to the starting point.",
      "Bring the heels together, keep the shoulders still, and read the tape without pulling it into the hollows of the body.",
    ],
    landmarks: ["Mid-shoulder: halfway along the top of the shoulder between where the neck ends and the shoulder point."],
    sources: ["ansur"],
  },
  arm_length: {
    steps: [
      "Make a fist and rest it on the hip so the elbow is bent to a right angle.",
      "Find the shoulder point, the bony outer edge at the tip of the shoulder.",
      "Run the tape from there down the outside of the arm, over the point of the elbow, to the far end of the wrist bone on the little-finger side.",
    ],
    landmarks: ["Shoulder point (acromion).", "Wrist bone: the knob on the little-finger side of the wrist."],
    differs: "Measured with the arm hanging straight the figure is shorter, because the tape no longer goes round the bent elbow. Body surveys also end on the thumb side of the wrist.",
    sources: ["en13402", "ansur"],
  },
  cb_sleeve: {
    steps: [
      "This needs a helper. Rest the hand on the hip with the elbow bent to about a right angle.",
      "Start at the centre of the back of the neck, on the bump at its base.",
      "Take the tape across the top of the shoulder to the shoulder point, down the outside of the arm over the point of the elbow, to the wrist bone.",
    ],
    landmarks: ["C7 (bump at the base of the neck).", "Shoulder point (acromion).", "Wrist bone on the little-finger side."],
    differs: "There are several conventions. Some shirtmakers measure on to the middle of the palm, which reads longer; the US Army survey starts on the spine below the neck with both arms raised. If a brand says how it measures sleeves, follow the brand.",
    sources: ["propercloth", "ansur"],
  },
  bicep: {
    steps: [
      "Let the arm hang loose at the side. Do not tense it.",
      "Pass the tape round the fullest part of the upper arm, usually close to the armpit, square to the arm.",
      "Keep it snug without denting the skin.",
    ],
    differs: "Health surveys measure halfway between shoulder and elbow; the US Army survey measures the flexed muscle, which is larger. For clothes, the relaxed fullest part is what a sleeve has to go round.",
    sources: ["propercloth", "nhanes", "ansur"],
  },
  forearm: {
    steps: ["Let the arm hang relaxed with the hand open.", "Pass the tape round the fullest part of the forearm, just below the elbow, square to the arm."],
    differs: "The only official definition found measures with the elbow bent and the fist clenched, which gives a larger figure.",
    sources: ["ansur"],
  },
  wrist: {
    steps: ["Bend the elbow and turn the palm up.", "Pass the tape round the wrist over the bony knob on the little-finger side, snug but not squeezing."],
    differs: "Body surveys measure in the narrow band just on the hand side of that knob, which reads slightly smaller. Over the bone is what a cuff has to fit.",
    sources: ["propercloth", "ansur"],
  },
  hand: {
    steps: [
      "Hold the hand flat and open with the fingers together and the thumb held away.",
      "Pass the tape round the hand over the knuckle at the base of the index finger and the knuckle at the base of the little finger. The thumb stays outside the tape.",
    ],
    differs: "The European standard specifies the right hand; glove makers usually ask for the dominant hand.",
    sources: ["ansur", "en13402"],
  },
  ring_finger: {
    steps: [
      "Wrap a narrow strip of paper round the base of the finger and mark where it overlaps. Measure the strip.",
      "Check the knuckle the same way. If the knuckle is larger, the ring has to pass it: use the larger figure.",
      "Measure when the hands are warm, late in the day.",
    ],
    differs: "The standard defines a ring's size by the inside of the ring, not by a measurement of the finger, and no official finger procedure was found. A jeweller's set of sizing rings is more reliable than paper or tape.",
    sources: ["ringsize"],
  },
  inseam: {
    steps: [
      "Stand barefoot and straight, feet slightly apart, weight on both feet.",
      "Hold a hard book or ruler level between the legs and raise it until it is snug against the body.",
      "Measure from the top edge of the book straight down to the floor. Marking the wall at the book's edge makes this easier alone.",
    ],
    mistakes: ["The book tilted, or not raised firmly enough.", "Bending to look at the floor end: use a mark on the wall or a helper."],
    sources: ["ansur", "en13402"],
  },
  outseam: {
    unsourced: true,
    steps: [
      "Stand barefoot and straight. Tie a cord round the natural waist to mark it.",
      "Measure from the cord at the side, over the curve of the hip, straight down to the floor.",
      "Do not bend to look: a helper reads the floor end.",
    ],
    differs: "Body surveys record vertical heights from the floor (to the navel, or to the top of the hip bone) rather than a tape following the hip, so their figures are shorter.",
    sources: ["ansur"],
  },
  rise: {
    unsourced: true,
    steps: [
      "Tie a cord round the natural waist.",
      "Sit upright on a hard, flat chair with feet flat on the floor.",
      "At the side, measure from the cord straight down to the chair seat.",
    ],
    mistakes: ["A soft or dished seat, or slouching, changes the reading."],
    differs: "To check it standing: measure from the floor up to the waist cord at the side, and subtract the inside leg. The body survey's \"crotch length\" is a different thing: the whole loop from the back waist through the legs to the front waist.",
    sources: ["ansur"],
  },
  thigh: {
    steps: [
      "Stand with weight on both feet and the legs just far enough apart that the thighs do not touch. Relax the leg.",
      "Pass the tape round the top of the thigh, just below the crease under the buttock, square to the leg.",
      "Keep it touching the skin without pressing in.",
    ],
    mistakes: ["The tape sunk into the crease under the buttock.", "A tensed thigh."],
    differs: "Health surveys measure halfway down the thigh, which is smaller.",
    sources: ["ansur", "nhanes05"],
  },
  knee: {
    unsourced: true,
    steps: ["Stand with feet a little apart and the knee relaxed, not locked.", "Pass the tape level round the knee over the middle of the kneecap."],
    landmarks: ["Kneecap: with the knee relaxed, pinch its sides and feel for the top and bottom edges."],
    sources: ["ansur"],
  },
  calf: {
    steps: [
      "Stand with feet a little apart and weight on both feet.",
      "Pass the tape level round the fullest part of the calf.",
      "Move it up and down a little and keep the largest reading.",
    ],
    sources: ["ansur", "nhanes05"],
  },
  ankle: {
    steps: ["Stand with weight on both feet.", "Pass the tape level round the narrowest part of the ankle, just above the ankle bones."],
    differs: "A tape taken diagonally round the heel and instep is a different, much larger measurement used for boots.",
    sources: ["ansur"],
  },
  foot_length: {
    steps: [
      "Late in the day, stand on a sheet of paper with full weight on both feet and the heel lightly touching a wall.",
      "Keep the toes flat. Have a helper mark the paper at the tip of the longest toe, holding the pencil upright.",
      "Measure straight from the wall edge to the mark. Do both feet and use the longer.",
    ],
    landmarks: ["Longest toe: the big toe or the second toe, whichever reaches further."],
    mistakes: ["Measuring seated, or with weight on the other foot.", "A sock pulling the toes back."],
    differs: "A shoe-shop measuring device also measures from the heel to the ball of the foot, and sizes the shoe by whichever is longer.",
    sources: ["ansur", "brannock", "en13402"],
  },
  foot_width: {
    steps: [
      "Stand on paper with weight on both feet.",
      "Place a book flat against each side of the forefoot, at the bulge at the base of the big toe and the bulge at the base of the little toe.",
      "Step off and measure the gap between the books, square to the length of the foot.",
    ],
    landmarks: ["Ball of the foot: the widest bulges at the base of the big toe and of the little toe."],
    mistakes: ["A big toe that angles outward is not the joint: measure at its base."],
    differs: "Shoe width letters depend on length as well as width, and differ between makers.",
    sources: ["ansur", "brannock"],
  },
};
