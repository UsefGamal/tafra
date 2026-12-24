"""Wrong tags in the exercise catalogue, corrected (Dec 2026).

free-exercise-db says "body only" for a pull-up and files a jumping split
squat under stretches, so a person without a bar was offered pull-ups and
the knee and ankle limits let the split squat through. Each fix names the
wrong value and the right one: the photo build stops when the dataset no
longer says what we corrected, so a fix never lands on a changed entry.

Read from each entry's own steps. A fix may only make things stricter
(tests/test_catalogue_fixes.py): more equipment, a higher level, or a move
that is training and not a stretch. "pull-up bar", "dip bars" and "bench"
are still bodyweight moves, with no weight to type (mobile lib/fixtures.js).
"""

BAR = "pull-up bar"
_BAR = {"equipment": ("body only", BAR)}
_HARDER = {"level": ("beginner", "intermediate")}
_TRAINING = {"category": ("stretching", "strength")}
_JUMP = {"category": ("stretching", "plyometrics")}
_DECLINE = {"equipment": ("body only", "bench")}

# id: {field: (what the dataset says, what is right)}
CATALOGUE_FIXES = {
    # Done hanging from a bar.
    "Pullups": {**_BAR, **_HARDER},
    "Chin-Up": {**_BAR, **_HARDER},
    "V-Bar_Pullup": {**_BAR, **_HARDER},
    "Wide-Grip_Rear_Pull-Up": _BAR,
    "Hanging_Leg_Raise": _BAR,
    "Hanging_Pike": _BAR,
    "Gorilla_Chin_Crunch": _BAR,
    "Wind_Sprints": {**_BAR, **_HARDER},
    "Scapular_Pull-Up": {"equipment": (None, BAR)},
    # Other things to hold on to.
    "Dips_-_Triceps_Version": {"equipment": ("body only", "dip bars"), **_HARDER},
    "Parallel_Bar_Dip": _HARDER,
    "Decline_Crunch": _DECLINE,
    "Decline_Oblique_Crunch": _DECLINE,
    "Decline_Reverse_Crunch": _DECLINE,
    # Jumps onto, off or over something, on one leg, or landing on the hands.
    "Front_Box_Jump": _HARDER,
    "Box_Jump_Multiple_Response": _HARDER,
    "Lateral_Box_Jump": _HARDER,
    "Depth_Jump_Leap": _HARDER,
    "Hurdle_Hops": _HARDER,
    "Front_Cone_Hops_or_hurdle_hops": _HARDER,
    "Single-Leg_Hop_Progression": _HARDER,
    "Single-Leg_Lateral_Hop": _HARDER,
    "Knee_Tuck_Jump": _HARDER,
    "Plyo_Push-up": _HARDER,
    "Incline_Push-Up_Depth_Jump": _HARDER,
    # Harder than "beginner" by their own steps.
    "Decline_Push-Up": _HARDER,
    "Clean_Deadlift": _HARDER,
    # Training moves filed under stretches. Split Squats' photos and our use
    # of it are the strength move; its steps jump (exerciseSafety.js JUMP).
    "Split_Squats": {**_TRAINING, "primaryMuscles": (["hamstrings"], ["quadriceps"]),
                     "secondaryMuscles": (["calves", "glutes", "quadriceps"], ["calves", "glutes", "hamstrings"])},
    "Sit_Squats": _TRAINING,
    "Superman": _TRAINING,
    "Lower_Back_Curl": {**_TRAINING, "primaryMuscles": (["abdominals"], ["lower back"])},
    "Toe_Touchers": _TRAINING,
    "Scissor_Kick": _TRAINING,
    "Frog_Hops": _JUMP,
    "Groiners": _JUMP,
}


def apply_fixes(exercises: list[dict], fixes: dict = CATALOGUE_FIXES) -> list[dict]:
    """The dataset's entries with the wrong tags corrected."""
    left = dict(fixes)
    out = []
    for e in exercises:
        fix = left.pop(e["id"], None)
        if fix:
            for field, (wrong, _right) in fix.items():
                if e.get(field) != wrong:
                    raise SystemExit(f"{e['id']}: {field} is {e.get(field)!r}, not {wrong!r}. Check content/catalogue_fixes.py")
            e = {**e, **{field: right for field, (_wrong, right) in fix.items()}}
        out.append(e)
    if left:
        raise SystemExit(f"content/catalogue_fixes.py names ids the dataset doesn't have: {sorted(left)}")
    return out
