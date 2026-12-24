"""The moves "Build a workout for me" may pick from (Dec 2026).

A person chose these, the way content/routines.py is written: the
free-exercise-db catalogue has no movement pattern and its tags mislead
(Pullups is "beginner, body only"), so it is good for looking things up and
not for prescribing. mobile/src/lib/workoutMaker.js picks only from here.

Rules for a row (tests/test_generator_pool.py checks them):
- No jumps, Olympic lifts, sprints or expert moves.
- It has hand-checked muscles (exercise_targets.py), a photo, and a verdict
  for every limit in safety_swaps.py.
- It is never added to gym_exercises.SEED_EXERCISES: saving a made workout
  puts its moves in the Library, as hand-built ones do.

Fields:
  pattern   the kind of movement, one of PATTERNS; a workout is a list of
            patterns to fill
  tier      1 = first choice for its pattern, 2 = a good second
  level     'beginner' or 'intermediate' (who may be given it)
  needs     equipment, all of it required; "Cable|Machine" = either one.
            "Bench" and "Bar" aren't kinds in Settings: BENCH_KINDS and
            BAR_KINDS say which kinds mean a gym that has them
  family    one move per family in a workout (never two pulldowns)
  spine     loaded bent over or on the back
  heavy     a big barbell lift: longer rest, further from failure
  reps, rest           for beginners
  reps_mid, rest_mid   for everyone else
"""

PATTERNS = [
    "squat", "lunge", "hinge", "glute", "quad_iso", "ham_iso", "hip_side",
    "push_h", "chest_iso", "push_v", "pull_h", "pull_v",
    "side_delt", "rear_delt", "biceps", "triceps", "calf", "core",
]

# Ticking one of these in Settings means a bench / a pull-up bar is there.
BENCH_KINDS = ["Barbell", "Machine", "Other"]
BAR_KINDS = ["Machine", "Cable", "Other"]

# Big multi-joint patterns: fewer reps and more rest once past beginner.
_BIG = {"squat", "hinge", "push_h", "push_v", "pull_h", "pull_v"}

_GROUP = {
    "push_h": "Chest", "chest_iso": "Chest", "pull_h": "Back", "pull_v": "Back",
    "push_v": "Shoulders", "side_delt": "Shoulders", "rear_delt": "Shoulders",
    "biceps": "Arms", "triceps": "Arms", "core": "Core",
}


def move(name, pattern, tier, level, needs, family, spine=False, heavy=False,
         bodyweight=None, reps=None, reps_mid=None, note=None):
    if bodyweight is None:
        bodyweight = not needs
    big = pattern in _BIG and tier == 1
    rest = 90 if big or pattern in ("glute", "lunge") else 60
    rest_mid = 150 if heavy else 120 if big and not bodyweight else rest
    if reps is None:
        reps = "8-12" if big else "8-12 per leg" if pattern == "lunge" else "10-15"
    if reps_mid is None:
        reps_mid = "8-20" if bodyweight else "6-10" if big else reps
    return {
        "name": name, "group": _GROUP.get(pattern, "Legs"), "pattern": pattern, "tier": tier,
        "level": level, "needs": needs, "family": family, "spine": spine, "heavy": heavy,
        "bodyweight": bodyweight, "reps": reps, "rest": rest, "reps_mid": reps_mid,
        "rest_mid": rest_mid, "note": note,
    }


_B, _I = "beginner", "intermediate"
_LEG = {"reps": "8-12 per leg", "reps_mid": "8-20 per leg"}
_HOLD = {"reps": "20-40s", "reps_mid": "20-40s"}

GENERATOR_POOL = [
    # ── Legs ─────────────────────────────────────────────────────────────
    move("Back Squat", "squat", 1, _I, ["Barbell"], "bb-squat", spine=True, heavy=True),
    move("Goblet Squat", "squat", 1, _B, ["Dumbbell|Kettlebell & bands"], "goblet"),
    move("Leg Press", "squat", 1, _B, ["Machine"], "leg-press"),
    move("Bodyweight Squat", "squat", 2, _B, [], "bw-squat"),
    move("Bulgarian Split Squat", "lunge", 1, _I, [], "split", **_LEG),
    move("Walking Lunge", "lunge", 2, _B, [], "lunge", **_LEG),
    move("Step-up", "lunge", 2, _B, [], "step", note="Use a low, steady step.", **_LEG),
    move("Romanian Deadlift", "hinge", 1, _B, ["Barbell"], "rdl", spine=True),
    move("Dumbbell Romanian Deadlift", "hinge", 1, _B, ["Dumbbell"], "rdl", spine=True,
         note="Push your hips back, dumbbells close to your legs, back flat."),
    move("Deadlift", "hinge", 1, _I, ["Barbell"], "deadlift", spine=True, heavy=True),
    move("45° Hip Extension", "hinge", 2, _B, ["Machine"], "hip-ext", spine=True, bodyweight=True),
    move("Single-leg Romanian Deadlift", "hinge", 2, _I, [], "sl-rdl", **_LEG),
    move("Kettlebell Swing", "hinge", 2, _I, ["Kettlebell & bands"], "swing", spine=True),
    move("Glute Bridge", "glute", 1, _B, [], "bridge"),
    move("Single-leg Glute Bridge", "glute", 2, _B, [], "bridge", **_LEG),
    move("Glute Bridge March", "glute", 2, _B, [], "bridge", **_LEG),
    move("Hip Thrust", "glute", 1, _I, ["Barbell"], "thrust", reps_mid="8-12",
         note="Upper back on a bench, a pad under the bar."),
    move("Leg Extension", "quad_iso", 1, _B, ["Machine"], "leg-ext"),
    move("Seated Leg Curl", "ham_iso", 1, _B, ["Machine"], "leg-curl"),
    move("Lying Leg Curl", "ham_iso", 2, _B, ["Machine"], "leg-curl"),
    move("Hip Abduction", "hip_side", 1, _B, ["Machine"], "abduct"),
    move("Side-lying Leg Raise", "hip_side", 2, _B, [], "abduct-floor",
         reps="10-15 per leg", reps_mid="12-20 per leg"),
    move("Standing Calf Raise", "calf", 1, _B, ["Machine"], "calf"),
    move("Seated Calf Raise", "calf", 2, _B, ["Machine"], "calf-seated"),
    move("Calf Raise", "calf", 1, _B, [], "calf"),
    # ── Chest ────────────────────────────────────────────────────────────
    move("Bench Press", "push_h", 1, _I, ["Barbell"], "flat-press", heavy=True),
    move("DB Chest Press", "push_h", 1, _B, ["Dumbbell", "Bench"], "flat-press"),
    move("Machine Chest Press", "push_h", 1, _B, ["Machine"], "machine-press",
         note="Handles level with the middle of your chest."),
    move("Incline Dumbbell Press", "push_h", 1, _B, ["Dumbbell", "Bench"], "incline-press"),
    move("Push-up", "push_h", 1, _B, [], "push-up"),
    move("Incline Push-up", "push_h", 2, _B, [], "push-up", reps="8-12",
         note="Hands on a sturdy bench, table or wall."),
    move("Decline Push-up", "push_h", 2, _I, [], "push-up"),
    move("Fly Machine", "chest_iso", 1, _B, ["Machine"], "fly"),
    # ── Back ─────────────────────────────────────────────────────────────
    move("Lat Pulldown", "pull_v", 1, _B, ["Cable|Machine"], "pulldown"),
    move("NG Lat Pulldown", "pull_v", 1, _B, ["Cable|Machine"], "pulldown"),
    move("1-Arm Lat Pulldown", "pull_v", 2, _B, ["Cable"], "pulldown", reps="10-15 per arm"),
    # Hard for most people at any level, so not the 8-20 of easier body-weight moves.
    move("Pull-up", "pull_v", 1, _I, ["Bar"], "pull-up", bodyweight=True, reps_mid="5-10",
         note="Use the assisted machine or a band if you need to."),
    move("Chin-up", "pull_v", 1, _I, ["Bar"], "pull-up", bodyweight=True, reps_mid="5-10",
         note="Use the assisted machine or a band if you need to."),
    move("Seated Cable Row", "pull_h", 1, _B, ["Cable"], "cable-row"),
    move("1-Arm Row Machine", "pull_h", 1, _B, ["Machine"], "m-row", reps="8-12 per arm", reps_mid="6-10 per arm"),
    move("One-Arm Dumbbell Row", "pull_h", 1, _B, ["Dumbbell"], "db-row", reps="8-12 per arm", reps_mid="6-10 per arm",
         note="Hand on a bench or sturdy chair."),
    move("Bent-over Row", "pull_h", 1, _I, ["Barbell"], "bb-row", spine=True),
    move("Inverted Row", "pull_h", 1, _B, ["Bar"], "inv-row", bodyweight=True),
    move("Superman Row", "pull_h", 2, _B, [], "prone-back"),
    move("Reverse Snow Angel", "pull_h", 2, _B, [], "prone-back"),
    # ── Shoulders ────────────────────────────────────────────────────────
    move("Overhead Press", "push_v", 1, _I, ["Barbell"], "ohp", spine=True, heavy=True),
    move("Seated Dumbbell Press", "push_v", 1, _B, ["Dumbbell", "Bench"], "db-ohp",
         note="Back against the bench. Stop with your elbows just under shoulder height."),
    move("Machine Shoulder Press", "push_v", 1, _B, ["Machine"], "m-ohp",
         note="Set the seat so the handles start level with your shoulders."),
    move("Pike Push-up", "push_v", 2, _I, [], "pike"),
    move("Lateral Raise", "side_delt", 1, _B, ["Dumbbell"], "lat-raise"),
    move("Lateral Raise in Scapula Plane", "side_delt", 1, _B, ["Dumbbell"], "lat-raise"),
    move("Y Cable Lateral Raise", "side_delt", 2, _I, ["Cable"], "lat-raise"),
    move("Face Pull", "rear_delt", 1, _B, ["Cable"], "face-pull"),
    move("Band Pull-apart", "rear_delt", 1, _B, ["Kettlebell & bands"], "pull-apart",
         note="Arms straight, pull the band to your chest, shoulders down."),
    move("Cable External Rotation", "rear_delt", 2, _B, ["Cable"], "ext-rot", reps="10-15 per arm"),
    # ── Arms ─────────────────────────────────────────────────────────────
    move("Dumbbell Curl", "biceps", 1, _B, ["Dumbbell"], "curl"),
    move("Hammer Curl", "biceps", 1, _B, ["Dumbbell"], "hammer"),
    move("HG Incline Curl", "biceps", 2, _B, ["Dumbbell", "Bench"], "hammer"),
    move("Preacher Curl Machine", "biceps", 2, _B, ["Machine"], "preacher"),
    move("Incline Cable Curl", "biceps", 2, _I, ["Cable"], "cable-curl"),
    move("Triceps Pushdown", "triceps", 1, _B, ["Cable"], "pushdown"),
    move("1-Arm Overhead Cable Extension", "triceps", 2, _I, ["Cable"], "oh-ext", reps="10-15 per arm"),
    move("Dumbbell Triceps Extension", "triceps", 1, _B, ["Dumbbell"], "oh-ext",
         note="One dumbbell in both hands, elbows pointing up."),
    move("Diamond Push-up", "triceps", 2, _I, [], "push-up", note="Hands close together under your chest."),
    move("Chair Dip", "triceps", 2, _B, [], "dip"),
    # ── Core ─────────────────────────────────────────────────────────────
    move("Plank", "core", 1, _B, [], "plank", **_HOLD),
    move("Side Plank", "core", 1, _B, [], "side-plank", reps="20-30s per side", reps_mid="20-40s per side"),
    move("Dead Bug", "core", 1, _B, [], "dead-bug", reps="8-12 per side", reps_mid="8-12 per side"),
    move("Bear Plank", "core", 2, _B, [], "bear", **_HOLD),
    move("Pallof Press", "core", 1, _B, ["Cable"], "pallof", reps="10-15 per side"),
    move("Cable Crunch", "core", 2, _B, ["Cable"], "crunch"),
    move("Cable Woodchop", "core", 2, _B, ["Cable"], "chop", reps="10-15 per side"),
    move("Hanging Knee Raise", "core", 2, _I, ["Bar"], "hang", bodyweight=True, reps_mid="8-15"),
]

# People the safety check keeps on easier training (safety.js beginnerOnlyOn)
# get none of these, nor anything that needs a barbell.
NOT_WHEN_LIMITED = ["Chair Dip", "Walking Lunge"]
# Holds for them are shorter.
LIMITED_HOLD = "20-30s"
# In the first 12 weeks after giving birth.
NOT_AFTER_BIRTH = ["Plank", "Cable Crunch"]
# Never both in one workout.
NEVER_TOGETHER = [["Back Squat", "Deadlift"]]
