"""Guided sessions on Home's "Or do something else" (Dec 2026)."""

import re

from content.guided_sessions import GUIDED_SESSIONS, OTHER_SPORTS

# Each line must give the follow-along player a time it can read.
TIMED = re.compile(r", \d+(\.\d+)? min$|, \d+s(/side)?$")
JUMP = re.compile(r"\b(jump|hop|bounc|skip|jack|burpee|skater|skier|sprint)")


def _lines(session, drill):
    return session["warmup"] + drill["lines"] + session["cooldown"]


def _low(line):
    """The line as played with "No jumping for now" on (lib/guidedSessions.js)."""
    if " | " not in line:
        return line
    main, alt = line.split(" | ")
    rest = main.split(", ", 1)[1]
    return f"{alt}, {rest}"


def test_each_session_has_more_than_five_drill_sets():
    for key, s in GUIDED_SESSIONS.items():
        assert len(s["drills"]) > 5, key
        assert len({d["key"] for d in s["drills"]}) == len(s["drills"]), key


def test_every_line_is_timed():
    for key, s in GUIDED_SESSIONS.items():
        for d in s["drills"]:
            for line in _lines(s, d):
                assert TIMED.search(line.split(" | ")[0]), f"{key}/{d['key']}: {line}"
                assert line.count(" | ") <= 1, line


def test_tick_names_are_unique_both_ways():
    for key, s in GUIDED_SESSIONS.items():
        for d in s["drills"]:
            for pick in (lambda x: x.split(" | ")[0], _low):
                names = [pick(x) for x in _lines(s, d) if not x.startswith("Rest,")]
                assert len(names) == len(set(names)), f"{key}/{d['key']}"


def test_jumps_have_a_low_impact_version():
    for key, s in GUIDED_SESSIONS.items():
        for d in s["drills"]:
            for line in _lines(s, d):
                main = line.split(" | ")[0].lower()
                if JUMP.search(main) and not re.search(r"step|walk|march", main.split(",")[0]):
                    assert " | " in line, f"{key}/{d['key']}: {line} needs a low-impact version"
                if " | " in line:
                    low = _low(line).lower().split(",")[0]
                    assert not JUMP.search(low) or re.search(r"step|walk|march", low), line


def test_sessions_stay_short():
    for key, s in GUIDED_SESSIONS.items():
        for d in s["drills"]:
            secs = 0
            for line in _lines(s, d):
                m = re.search(r"(\d+(?:\.\d+)?) min$", line.split(" | ")[0])
                n = re.search(r"(\d+)s(/side)?$", line.split(" | ")[0])
                secs += float(m.group(1)) * 60 if m else int(n.group(1)) * (2 if n.group(2) else 1)
            assert 4 * 60 <= secs <= 35 * 60, f"{key}/{d['key']}: {secs / 60:.0f} min"


def test_other_sports():
    names = [x["name"] for x in OTHER_SPORTS]
    assert len(names) == len(set(names)) and names[-1] == "Other"
    assert all(isinstance(x["match"], bool) for x in OTHER_SPORTS)


def _move(line):
    return re.sub(r"\s+\d.*$", "", re.sub(r"[,(].*$", "", line)).strip()


def test_photos_only_name_moves_we_play():
    from content.guided_sessions import GUIDED_PHOTOS

    moves = set()
    for s in GUIDED_SESSIONS.values():
        for d in s["drills"]:
            for line in _lines(s, d):
                moves.add(_move(line.split(" | ")[0]))
                moves.add(_move(_low(line)))
    assert set(GUIDED_PHOTOS) <= moves, sorted(set(GUIDED_PHOTOS) - moves)
