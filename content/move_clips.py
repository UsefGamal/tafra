"""Short looping clips for moves (Dec 2026): the move itself, moving.

Each clip is a few seconds of a free Pexels video (Pexels licence: free to
use in apps, no credit needed; we credit the videographers in Settings >
About). scripts/fetch_move_clips.py downloads the small SD file at build
time and turns the segment into a silent looping WebM (forward, then back,
so the loop has no jump) plus a still frame, into mobile/public/move-clips/.
A clip wins over the move's photo (content/move_photos.py) and over the
exercise catalogue's photos of the same name; under Reduce motion the still
frame shows until it is tapped.

Clips are only for moves a clip really shows: a low-impact version (step
jacks, a slow march), a hold shown by a moving clip, or a punch the clip
doesn't throw keeps its photo. Yoga clips come from two studios (Polina
Tankilevitch and Vlada Karpovich, who also took the yoga photos); warm-up
and boxing clips from Ketut Subiyanto, a different boxer from the boxing
photos.
"""

VIDEO = "https://videos.pexels.com/video-files/{id}/{id}-{file}.mp4"

# (key, video id, file size and rate, videographer, what it shows,
#  start s, length s, move names). A name may also be a photo id from
#  content/move_photos.py, meaning every move that photo shows.
MOVE_CLIPS = [
    # Yoga: Polina Tankilevitch, white studio, black mat.
    ('mountain', 6739141, 'sd_360_640_30fps', 'Polina Tankilevitch', 'reach up from mountain pose', 0.0, 2.5,
     ['Mountain pose', 'Stand tall']),
    ('backbend', 6739141, 'sd_360_640_30fps', 'Polina Tankilevitch', 'standing back bend', 1.0, 3.0,
     ['Standing back bend']),
    ('chair', 6739155, 'sd_360_640_30fps', 'Polina Tankilevitch', 'into chair pose', 0.0, 2.4, ['Chair pose']),
    ('warrior-2', 6739133, 'sd_360_640_30fps', 'Polina Tankilevitch', 'into warrior II', 0.0, 4.3, ['Warrior II']),
    ('triangle', 6739151, 'sd_360_640_30fps', 'Polina Tankilevitch', 'into triangle', 0.0, 3.8, ['Triangle']),
    ('wide-fold', 6739145, 'sd_360_640_30fps', 'Polina Tankilevitch', 'wide-leg fold', 0.0, 3.4, ['Wide-leg fold']),
    ('fold', 6739149, 'sd_360_640_30fps', 'Polina Tankilevitch', 'standing forward fold', 0.0, 3.0,
     ['Forward fold', 'Half lift']),
    ('cobra', 6739149, 'sd_360_640_30fps', 'Polina Tankilevitch', 'lying to cobra', 5.5, 3.0, ['Cobra']),
    ('down-dog', 6739117, 'sd_640_360_25fps', 'Polina Tankilevitch', 'plank to downward dog', 0.0, 4.0,
     ['Downward dog']),
    ('dolphin', 6739154, 'sd_360_640_30fps', 'Polina Tankilevitch', 'dolphin pose', 0.0, 4.3, ['Dolphin pose']),
    ('easy-seat', 6739111, 'sd_360_640_30fps', 'Polina Tankilevitch', 'breathing in easy seat', 0.0, 2.9,
     [4534590]),
    ('seated-fold', 6739148, 'sd_360_640_30fps', 'Polina Tankilevitch', 'into a seated fold', 1.0, 2.4, [4534645]),
    # Yoga: Vlada Karpovich (same shoot as the yoga photos).
    ('warrior-1', 4535145, 'sd_360_640_25fps', 'Vlada Karpovich', 'crescent lunge into warrior I', 0.0, 3.5, ['Warrior I']),
    ('side-angle', 4535143, 'sd_640_360_25fps', 'Vlada Karpovich', 'warrior II to side angle', 2.5, 4.0,
     ['Side angle']),
    ('boat', 4535119, 'sd_360_640_25fps', 'Vlada Karpovich', 'into boat pose', 0.5, 3.5, ['Boat pose', 'V-sit hold']),
    ('bridge', 4535164, 'sd_640_360_30fps', 'Vlada Karpovich', 'lifting into bridge', 0.0, 4.0, ['Bridge']),
    ('child', 4535114, 'hd_1280_720_50fps', 'Vlada Karpovich', "into child's pose", 0.0, 4.0, ["Child's pose", "Child's pose rest"]),
    ('tree', 4535132, 'sd_640_360_30fps', 'Vlada Karpovich', 'into tree pose', 2.5, 3.0, [4534587]),
    ('low-lunge', 4535129, 'sd_640_360_30fps', 'Vlada Karpovich', 'low lunge, arms up', 0.0, 3.0, ['Low lunge']),
    ('lizard', 4535165, 'sd_640_360_30fps', 'Vlada Karpovich', 'lizard pose', 0.0, 4.0, ['Lizard pose']),
    # Warm-ups: Ketut Subiyanto (same couple as the warm-up photos).
    ('jacks', 4859226, 'sd_640_360_25fps', 'Ketut Subiyanto', 'jumping jacks', 1.0, 2.4, ['Jumping jacks']),
    ('high-knees', 4859220, 'sd_640_360_25fps', 'Ketut Subiyanto', 'high knees at a wall', 0.0, 3.0,
     ['High knees', 'Fast high knee march', 'Fast feet', 'Jog in place']),
    # Boxing: Ketut Subiyanto, one boxer shadow boxing in a bright gym.
    ('guard', 4804849, 'sd_640_360_25fps', 'Ketut Subiyanto', 'guard, light punches', 0.0, 3.0, [9944902]),
    ('straight', 4804855, 'sd_640_360_25fps', 'Ketut Subiyanto', 'jab and cross', 0.0, 3.0,
     [9944908, 9944909]),
    ('combo', 4804863, 'sd_640_360_25fps', 'Ketut Subiyanto', 'hooks and slips', 1.4, 3.0,
     [9944892, 9944898]),
]


def _names():
    from content.move_photos import MOVE_PHOTO_GROUPS

    by_photo = {pid: names for pid, _, _, names in MOVE_PHOTO_GROUPS}
    out = {}
    for key, *_, names in MOVE_CLIPS:
        for n in names:
            for name in by_photo[n] if isinstance(n, int) else [n]:
                out[name] = key
    return out


MOVE_CLIP_KEYS = _names()
VIDEOGRAPHERS = sorted({c[3] for c in MOVE_CLIPS})
