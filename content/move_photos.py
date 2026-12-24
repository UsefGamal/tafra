"""Real photos for moves the free-exercise-db photos don't cover (Dec 2026).

Every move shows a photo of a real person. Follow along, the Plan's warm-up
list and the move's own page look in this order (mobile/src/lib/movePicture.js):
  1. MOVE_PHOTOS below (a Pexels photo),
  2. a free-exercise-db photo (content/exercise_photos.py EXERCISE_PHOTOS,
     content/guided_sessions.py GUIDED_PHOTOS and MOVE_DB_PHOTOS below),
  3. for a timed line ("5 min easy walk"), TIMED_LINE_PHOTOS.

The Pexels photos are free to use in apps, no credit needed (pexels.com/license);
Settings > About credits the photographers anyway. They are downloaded at build
time by scripts/fetch_move_photos.py into mobile/public/move-photos/ (gitignored).
Each group comes from one shoot where it can, so a session keeps one look:
boxing is one boxer in one gym, yoga one teacher in one room. Every photo was
checked by eye; where no photo of the exact move exists the closest pose
stands in (the comment after the id says what it shows).
"""

PEXELS = "https://images.pexels.com/photos/{id}/pexels-photo-{id}.jpeg?auto=compress&w=850"

# Pexels photo id -> (photographer, what it shows), and the moves it shows.
MOVE_PHOTO_GROUPS = [
    (9944902, 'KoolShooters', 'guard stance', [
        'Hip turns in your stance', 'Step forward and back in stance', 'Side steps', 'Pivot off the lead foot',
        'Light bounce on the toes', 'Free round', 'Round four: everything', 'Last burst', 'Speed round',
        'Circle and punch',
    ]),
    (9944908, 'KoolShooters', 'jab', [
        'Jab', 'Fast jabs', 'Round one: jab and move',
    ]),
    (9944909, 'KoolShooters', 'straight punch', [
        '1-2', '1-2 up', '1-1-2', 'Double one-twos', 'Fast one-twos', 'Straight punches nonstop', 'Slow',
        'Punch the air',
    ]),
    (9944892, 'KoolShooters', 'hook', [
        'Hooks', 'Low hooks', '1-2-3-2', 'Round three: high and low',
    ]),
    (9944896, 'KoolShooters', 'uppercut', [
        'Uppercuts from a dip',
    ]),
    (9944899, 'KoolShooters', 'body punch', [
        'Body', 'Jab to the body',
    ]),
    (9944900, 'KoolShooters', 'block', [
        'Block',
    ]),
    (9944910, 'KoolShooters', 'duck under', [
        'Duck under', 'Roll under a hook',
    ]),
    (9944898, 'KoolShooters', 'slip', [
        'Slip left and right', 'Round two: combos and slips',
    ]),
    (4534634, 'Vlada Karpovich', 'boat', [
        'Boat pose', 'V-sit hold', 'Hollow hold', 'Hollow Body Hold', 'Hollow rocks',
    ]),
    (4534632, 'Vlada Karpovich', 'bridge', [
        'Bridge',
    ]),
    (4534597, 'Vlada Karpovich', "child's pose", [
        "Child's pose rest", 'Thread the needle',
    ]),
    (4534594, 'Vlada Karpovich', 'standing split', [
        'Warrior III',
    ]),
    (4534578, 'Vlada Karpovich', 'downward dog', [
        'Downward dog', 'Dolphin pose', 'Pike Push-up', 'Pike push-ups', 'Incline Pike Push-up',
    ]),
    (4534590, 'Vlada Karpovich', 'easy seat', [
        'Easy breathing', 'Deep breaths', 'Box breathing', 'Slow breathing',
    ]),
    (4534693, 'Vlada Karpovich', 'deep squat', [
        'Frog pose', 'Goddess squat', 'Deep squat hold',
    ]),
    (4534685, 'Vlada Karpovich', 'half lift', [
        'Half lift',
    ]),
    (4534609, 'Vlada Karpovich', 'half moon', [
        'Half moon',
    ]),
    (4534653, 'Vlada Karpovich', 'pigeon', [
        'Half pigeon',
    ]),
    (4534640, 'Vlada Karpovich', 'knees to chest', [
        'Happy baby', 'Happy baby rock', 'Reclined butterfly', 'Windshield wipers',
    ]),
    (4534645, 'Vlada Karpovich', 'seated fold', [
        'Seated forward fold', 'Head to knee fold',
    ]),
    (4534603, 'Vlada Karpovich', 'kneeling lunge', [
        'Low lunge', 'Lizard pose',
    ]),
    (4534575, 'Vlada Karpovich', 'reverse warrior', [
        'Reverse warrior',
    ]),
    (4534576, 'Vlada Karpovich', 'side angle', [
        'Side angle',
    ]),
    (4534658, 'Vlada Karpovich', 'sphinx', [
        'Sphinx',
    ]),
    (4534585, 'Vlada Karpovich', 'cobra', [
        'Cobra',
    ]),
    (4534587, 'Vlada Karpovich', 'tree', [
        'Tree pose', 'Single-leg balance',
    ]),
    (4534589, 'Vlada Karpovich', 'triangle', [
        'Triangle',
    ]),
    (4534586, 'Vlada Karpovich', 'warrior II', [
        'Warrior II',
    ]),
    (4534678, 'Vlada Karpovich', 'wide-leg fold', [
        'Wide-leg fold',
    ]),
    (4534679, 'Vlada Karpovich', 'forward fold', [
        'Forward fold',
    ]),
    (6739087, 'Polina Tankilevitch', 'chair', [
        'Chair pose',
    ]),
    (6739078, 'Polina Tankilevitch', 'warrior I', [
        'Warrior I',
    ]),
    (6739089, 'Polina Tankilevitch', 'lying still', [
        'Lying still', 'Floor Slides',
    ]),
    (6739050, 'Polina Tankilevitch', 'standing tall, arms up', [
        'Mountain pose', 'Stand tall', 'Standing back bend',
    ]),
    (6739074, 'Polina Tankilevitch', 'legs up', [
        'Legs up the wall',
    ]),
    (7592505, 'Miriam Alonso', 'eagle', [
        'Eagle pose',
    ]),
    (4853083, 'Ketut Subiyanto', 'high knees', [
        'March on the spot', 'Slow march', 'Fast march', 'Free march', 'Steady march', 'High knee march',
        'Fast high knee march', 'March with high knees', 'Knee raises', 'Standing knee drives', 'High knees',
        'Fast feet', 'Fast toe taps', 'Jog in place',
    ]),
    (4853085, 'Ketut Subiyanto', 'jumping jacks', [
        'Jumping jacks', 'Step jacks', 'Step jacks with arm reach',
    ]),
    (4853064, 'Ketut Subiyanto', 'arms up the wall', [
        'Wall angels', 'Wall Slide', 'Forward Wall',
    ]),
    (4426393, 'Ketut Subiyanto', 'standing quad stretch', [
        'Standing quad stretch', 'Dancer pose',
    ]),
    (4426322, 'Ketut Subiyanto', 'standing knee hug', [
        'Standing knee hug', 'Walking knee hugs', 'Standing knee to elbow', 'Standing side crunch',
    ]),
    (4803880, 'Ketut Subiyanto', 'push-up on a ledge', [
        'Wall Push-up', 'Wall push hold',
    ]),
    (13965339, 'Amar Preciado', 'calf raise', [
        'Calf raises', 'Heel raises', 'Single-leg Calf Raise', 'Squat to calf raise', 'Tibia Wall',
    ]),
    (13896897, 'Jonathan Borba', 'step-up on a box', [
        'Step-up',
    ]),
    (6443475, 'Pavel Danilyuk', 'side-lying leg raise', [
        'Side-lying Leg Raise',
    ]),
    (30246184, 'Andrea Musto', 'burpee', [
        'Burpees', 'Step-back burpees',
    ]),
    (8401198, 'RDNE Stock project', 'feet-up push-up', [
        'Feet-elevated Pike Push-up',
    ]),
    (4775201, 'Maksim Goncharenok', 'push-up', [
        'Knee Push-up', 'Archer Push-up',
    ]),
    (6740055, 'Mikhail Nilov', 'wall sit', [
        'Wall Sit', 'Wall sit',
    ]),
]

# These win over exercise_photos.py and GUIDED_PHOTOS on purpose (e.g. Bridge,
# Child's pose rest, Seated forward fold), so yoga moves share one room.
MOVE_PHOTOS = {name: pid for pid, _, _, names in MOVE_PHOTO_GROUPS for name in names}
PHOTOGRAPHERS = sorted({by for _, by, _, _ in MOVE_PHOTO_GROUPS})

# Moves the free-exercise-db photos show (by dataset id), for names the
# catalogue doesn't match by itself. Some are the nearest move in the set.
MOVE_DB_PHOTOS = {
    'Ankle rolls': 'Ankle_Circles',
    'Arm cross swings': 'Dynamic_Chest_Stretch',
    'Arm swings': 'Arm_Circles',
    'Bear crawl hold': 'Cat_Stretch',
    'Bird dog hold': 'Cat_Stretch',
    'Bird Dog': 'Cat_Stretch',
    'Locust pose': 'Superman',
    'Box Pistol Squat': 'Bodyweight_Squat',
    'Boxer shuffle': 'Rope_Jumping',
    'Chest doorway stretch': 'One_Arm_Against_Wall',
    'Chest opener': 'Chest_And_Front_Of_Shoulder_Stretch',
    'Chest stretch': 'Chest_And_Front_Of_Shoulder_Stretch',
    'Chin tucks': 'Chin_To_Chest_Stretch',
    'Curtsy lunges': 'Crossover_Reverse_Lunge',
    'Doorway chest stretch': 'One_Arm_Against_Wall',
    'Easy walk': 'Trail_Running_Walking',
    'Fast reverse lunges': 'Bodyweight_Walking_Lunge',
    'Figure four': 'Ankle_On_The_Knee',
    'Foam roll quads and calves': 'Quadriceps-SMR',
    'Forearm to high plank': 'Plank',
    'Front Leg Swing': 'Front_Leg_Raises',
    'Half neck rolls': 'Side_Neck_Stretch',
    'Hamstring sweeps': 'Standing_Hamstring_and_Calf_Stretch',
    'Heel taps': 'Alternate_Heel_Touchers',
    'Hip openers': 'Standing_Hip_Circles',
    'Knee Plank': 'Plank',
    'Leg lowers': 'Flat_Bench_Lying_Leg_Raise',
    'Leg swings': 'Front_Leg_Raises',
    'Light bounce': 'Rope_Jumping',
    'Long-lever Plank': 'Plank',
    'Lower Body Warm-up': 'Bodyweight_Squat',
    'Lying side stretch': 'Side-Lying_Floor_Stretch',
    'Neck nods and turns': 'Side_Neck_Stretch',
    'Plank Shoulder Taps': 'Plank',
    'Plank jacks': 'Plank',
    'Plank shoulder taps': 'Plank',
    'Plank step-outs': 'Plank',
    'Pull-up Negative': 'Pullups',
    'Push-ups': 'Pushups',
    'Reach and Pull-down': 'Overhead_Stretch',
    'Reverse Snow Angel': 'Superman',
    'Reverse lunges': 'Bodyweight_Walking_Lunge',
    'Roll up slowly': 'Standing_Toe_Touches',
    'Rope swing march': 'Rope_Jumping',
    'Scapula Push Plus': 'Plank',
    'Scapula squeezes': 'Elbows_Back',
    'Scapular retractions': 'Elbows_Back',
    'Seated twist': 'Spinal_Stretch',
    'Shake it out': 'Trail_Running_Walking',
    'Shoulder shrugs': 'Shoulder_Raise',
    'Side lunge reach': 'Bodyweight_Walking_Lunge',
    'Side taps': 'Rope_Jumping',
    'Skater hops': 'Lateral_Bound',
    'Skaters': 'Lateral_Bound',
    'Skier steps': 'Rope_Jumping',
    'Slow half neck rolls': 'Side_Neck_Stretch',
    'Squat to reach': 'Bodyweight_Squat',
    'Standing Torso Twist': 'Torso_Rotation',
    'Standing cat-cow': 'Cat_Stretch',
    'Standing figure four': 'Ankle_On_The_Knee',
    'Standing forward fold': 'Standing_Toe_Touches',
    'Steady march with rope swings': 'Rope_Jumping',
    'Step forward and back': 'Rope_Jumping',
    'Swimmers': 'Superman',
    'Toe taps forward and back': 'Rope_Jumping',
    'Torso turns': 'Torso_Rotation',
    'Walk around': 'Trail_Running_Walking',
    'Walk it off': 'Trail_Running_Walking',
    'Wall Handstand Hold': 'Handstand_Push-Ups',
    'Wood chops': 'Torso_Rotation',
    'Wrist and forearm stretch': 'Kneeling_Forearm_Stretch',
    'Wrist stretches': 'Side_Wrist_Pull',
    'Y-Bench': 'Superman',
}

# A timed line ("10 min cycling ...") -> a free-exercise-db photo of the
# activity. The activity named first in the line wins.
TIMED_LINE_PHOTOS = [
    ('jog', 'Jogging_Treadmill'),
    ('cycling', 'Bicycling_Stationary'),
    ('bike', 'Bicycling_Stationary'),
    ('walk on the treadmill', 'Walking_Treadmill'),
    ('walk', 'Trail_Running_Walking'),
    ('easy pace', 'Walking_Treadmill'),
]


def photo_ids() -> list[int]:
    """Every Pexels photo the app uses, once each, sorted."""
    return sorted({pid for pid, _, _, _ in MOVE_PHOTO_GROUPS})
