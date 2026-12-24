"""Safety swaps only name exercises the app knows (SAFE-2)."""

from content.exercise_targets import EXERCISE_TARGETS
from content.generator_pool import GENERATOR_POOL
from content.interval_program import INTERVAL_MOVES, PRESET_MOVES
from content.routines import ROUTINES
from content.safety_swaps import AREAS, FINE, JUMPS, SWAPS


def test_limits_are_pregnancy_and_the_areas():
    assert set(SWAPS) == {"pregnancy", *AREAS, "impact"}


def test_every_name_is_a_known_exercise():
    for limit, table in SWAPS.items():
        for name, options in table.items():
            assert name in EXERCISE_TARGETS, f"{limit}: {name}"
            for o in options:
                assert o in EXERCISE_TARGETS, f"{limit}: {name} -> {o}"
                assert o != name, f"{limit}: {name} swaps to itself"


def test_a_swap_is_not_itself_unsafe_for_the_same_limit():
    for limit, table in SWAPS.items():
        for name, options in table.items():
            for o in options:
                assert o not in table, f"{limit}: {name} -> {o}, which is swapped too"


def test_pregnancy_knee_and_ankle_swap_every_jump():
    for limit in ("pregnancy", "knee", "ankle"):
        for name in JUMPS:
            assert SWAPS[limit].get(name), f"{limit}: {name} is not swapped"


def test_every_jumping_interval_move_has_a_swap():
    jumpy = [m for m in INTERVAL_MOVES if "Jump" in m or m == "Butt Kicks"]
    assert jumpy and set(jumpy) <= set(JUMPS)


def test_hiit_and_tabata_presets_keep_moves_with_no_jumping():
    for key in ("hiit", "tabata", "hiit45"):
        for m in PRESET_MOVES[key]:
            if m in SWAPS["impact"]:
                assert SWAPS["impact"][m], f"{key}: {m} would be left out"



def _every_move():
    """Every move a person can be given: the routines, the Intervals
    list, the workout generator's pool and every swap (from and to)."""
    names = {ex["name"] for r in ROUTINES for day in r["program"] for ex in day["exercises"]}
    names |= set(INTERVAL_MOVES)
    names |= {m["name"] for m in GENERATOR_POOL}
    for table in SWAPS.values():
        for name, options in table.items():
            names |= {name, *options}
    return names


def test_every_move_is_reviewed_for_every_limit():
    """C-F3: each move is swapped or listed as fine for each limit, so a
    new routine move can't skip the review (Hollow Hold did)."""
    assert set(FINE) == set(SWAPS)
    moves = _every_move()
    for limit, table in SWAPS.items():
        fine = set(FINE[limit])
        assert len(fine) == len(FINE[limit]), f"{limit}: a name is listed twice"
        both = fine & set(table)
        assert not both, f"{limit}: both swapped and fine: {sorted(both)}"
        missing = moves - fine - set(table)
        assert not missing, f"{limit}: not reviewed: {sorted(missing)}"
        extra = fine - moves
        assert not extra, f"{limit}: fine but used nowhere: {sorted(extra)}"


def test_audit_gaps_are_swapped():
    """The moves the coach audit found kept (C-F3)."""
    must = {
        "pregnancy": ["Hollow Hold", "Single-leg Glute Bridge", "Mountain Climbers", "Kettlebell Swing"],
        "knee": ["Goblet Squat", "Step-up"],
        "shoulder": ["Chair Dip", "Chin-up"],
        "elbow_wrist": ["Chin-up"],
        "hip": ["Romanian Deadlift"],
        "lower_back": ["Kettlebell Swing"],
        "ankle": ["Easy Run"],
    }
    for limit, names in must.items():
        for name in names:
            assert SWAPS[limit].get(name), f"{limit}: {name}"


def test_nothing_supine_is_kept_in_pregnancy():
    lying = [m for m in _every_move() if any(w in m for w in ("Bridge", "Hollow", "Dead Bug", "Bench Press", "Crunch", "Floor Slides"))]
    assert lying
    for m in lying:
        assert m in SWAPS["pregnancy"], m


def test_review_panel_swaps():
    """The review panel's calls on PR #305: hanging, lying face up and
    pubic-joint load go in pregnancy; loaded overhead goes for a shoulder;
    the Copenhagen lever goes for a knee."""
    want = {
        "pregnancy": {"Pull-up": "Lat Pulldown", "Chin-up": "Lat Pulldown",
                      "Inverted Row": "Seated Cable Row", "Copenhagen Plank": "Side Plank"},
        "shoulder": {"1-Arm Overhead Cable Extension": "Triceps Pushdown"},
        "knee": {"Copenhagen Plank": "Side Plank"},
    }
    for limit, pairs in want.items():
        for name, first in pairs.items():
            assert SWAPS[limit][name][0] == first, f"{limit}: {name}"
            assert name not in FINE[limit]


def test_generator_pool_verdicts():
    """The coach review of the generator's new moves (24 Dec 2026)."""
    want = {
        "pregnancy": {"Hip Thrust", "Lying Leg Curl"},
        "shoulder": {"Machine Shoulder Press", "Seated Dumbbell Press", "Dumbbell Triceps Extension", "Diamond Push-up"},
        "elbow_wrist": {"Dumbbell Triceps Extension", "Diamond Push-up"},
        "lower_back": {"Dumbbell Romanian Deadlift", "Hip Thrust"},
        "hip": {"Dumbbell Romanian Deadlift", "Hip Thrust"},
        "knee": set(),
        "ankle": set(),
        "impact": set(),
    }
    new = {
        "Dumbbell Romanian Deadlift", "Machine Shoulder Press", "Seated Dumbbell Press", "Dumbbell Triceps Extension",
        "Diamond Push-up", "Hip Thrust", "Lying Leg Curl", "Machine Chest Press", "One-Arm Dumbbell Row",
        "Band Pull-apart", "Incline Push-up",
    }
    for limit, names in want.items():
        assert new & set(SWAPS[limit]) == names, limit
        assert new - names <= set(FINE[limit]), limit


def test_older_verdicts_the_generator_review_changed():
    """24 Dec 2026: moves the generator can hand out freely, kept until then."""
    want = {
        "elbow_wrist": ["Inverted Row"],
        "lower_back": ["Reverse Snow Angel", "Cable Crunch", "Cable Woodchop", "Hanging Knee Raise"],
        "hip": ["Glute Bridge March"],
        "shoulder": ["Reverse Snow Angel"],
        "ankle": ["Single-leg Romanian Deadlift"],
    }
    for limit, names in want.items():
        for name in names:
            assert SWAPS[limit].get(name), f"{limit}: {name}"
