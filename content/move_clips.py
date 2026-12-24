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

Gym clips (WGER_CLIPS) are the lifter Goulart's videos from wger.de, licence
CC BY-SA 4.0: the app must name the author, the licence and what we changed
(Settings > About lists each one), and the finished clips stay under the same
licence. Each file has its checksum, so a changed file stops the build.
"""

from typing import NamedTuple

VIDEO = "https://videos.pexels.com/video-files/{id}/{id}-{file}.mp4"
WGER_VIDEO = "https://wger.de/media/exercise-video/{file}"


class Clip(NamedTuple):
    """One clip to make. `crop` is (left, top, width) of the video's frame, as
    parts of its width, height and width; without it the middle is used.
    `blur` boxes (left, top, width, height, as parts of the frame) hide other
    people in the gym."""

    key: str
    id: int  # Pexels video id, or the wger exercise id
    file: str
    by: str
    what: str
    start: float
    length: float
    names: list
    crop: tuple | None = None
    sha256: str = ""  # set for every wger file
    blur: tuple = ()

    @property
    def wger(self) -> bool:
        return bool(self.sha256)

    @property
    def url(self) -> str:
        return WGER_VIDEO.format(file=self.file) if self.wger else VIDEO.format(id=self.id, file=self.file)


# (key, video id, file size and rate, videographer, what it shows,
#  start s, length s, move names). A name may also be a photo id from
#  content/move_photos.py, meaning every move that photo shows.
PEXELS_CLIPS = [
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
    # Gym moves the wger set doesn't show well.
    ('push-up', 6893310, 'sd_640_360_25fps', 'Kampus Production', 'push-up in a gym', 9.3, 1.2,
     ['Push-up', 'Push-ups', 'Light push-ups', 'Pushups'], (.1, 0, .84375)),
    ('incline-push-up', 4804817, 'sd_640_360_25fps', 'Ketut Subiyanto', 'push-up, hands on a bench', 4.4, 1.25,
     ['Incline Push-up', 'Incline push-ups', 'Incline Push-up (easier)'], (.156, 0, .84375)),
    ('glute-bridge', 4535164, 'sd_640_360_30fps', 'Vlada Karpovich', 'glute bridge', 0.0, 2.3,
     ['Glute Bridge', 'Glute bridges', 'Butt_Lift_Bridge']),
    ('bodyweight-squat', 7426039, 'sd_640_360_30fps', 'Kindel Media', 'bodyweight squat, arms forward', 2.7, 1.2,
     ['Bodyweight Squat', 'Bodyweight squats', 'Air Squat', 'Squats', 'Slow squats']),
    ('forward-lunge', 5025832, 'sd_360_640_25fps', 'olia danilevich', 'step into a lunge and back', 0.1, 2.1,
     ['Alternating lunges']),
]

WGER_AUTHOR = "Goulart"
WGER_LICENCE = "CC BY-SA 4.0"

# (key, file on wger.de as "exercise id/file", what it shows, start s,
#  length s, crop, sha256 of the file, move names, blur boxes). A name with
#  underscores is a free-exercise-db id, for the catalogue page of that move.
WGER_CLIPS = [
    ("dumbbell-curl", "92/4b2bd6aa-6104-48c1-a7db-4a333dc2aff0.mp4", "dumbbell curl", 3.55, 0.95, (0.078, 0, 0.84375),
     "8c313e2310f7766dbed2fdba0bf80149045b2ab6a44977b90054e7259ed9c277",
     ["Dumbbell Curl", "Dumbbell_Bicep_Curl"]),
    ("hammer-curl", "272/90caa959-13da-4620-94cb-d99212158bb8.mp4", "hammer curl", 2.7, 1.0, (0.078, 0, 0.84375),
     "7c3585cb5484930782fbcfea5fc5604574981c053430a297bf32f1451c08da65",
     ["Hammer Curl", "Hammer DB Curl", "Hammer_Curls"]),
    ("dumbbell-rdl", "507/7dbdf3ed-cd14-4a1a-8906-3f8bde7b87f1.mp4", "Romanian deadlift with dumbbells", 4.4, 2.3, (0.078, 0, 0.84375),
     "2186772a0db2107b3eb410d4be5b53dcfab90c20783f41a25f28d5b7878047f4",
     ["Dumbbell Romanian Deadlift"]),
    ("bulgarian-squat", "1706/b49070e3-e460-4ad5-be17-fbcaa13ba6e9.mp4", "rear foot on a bench, dumbbells", 12.7, 1.4, (0.05, 0, 0.84375),
     "ffec16adb1329d3dad6a757f202c1b9f53ce4c599b19d70c202ed2212e79fb40",
     ["Bulgarian Split Squat"], [(0.32, 0.54, 0.045, 0.08)]),
    ("lateral-raise", "348/db747ec0-6f38-4735-a0e4-5e5048a7536c.mp4", "dumbbell lateral raise", 4.0, 0.65, (0.12, 0, 0.8),
     "38801f8ac28dd7e5dfc7f3e9f9abafd127985a3a12c6b128eb4986d28838560f",
     ["Lateral Raise", "Side_Lateral_Raise"]),
    ("seated-calf-raise", "590/aced4d22-1d08-49a0-90e8-09b2c07b7f00.mp4", "seated calf raise machine", 3.4, 1.0, (0.1, 0, 0.8),
     "b57dfc1b4747e98b4d9eef105ad83f91847dae5fa4b5b446d1532932f9f95cad",
     ["Seated Calf Raise"]),
    ("cable-row", "1117/164a6d0d-dacf-44f3-81f1-8e74a35b0300.mp4", "seated cable row", 7.1, 1.05, (0.078, 0, 0.84375),
     "b557c9a6bc34177629d5732050940599b43ba5c21e70200273d5a993131f16b3",
     ["Seated Cable Row", "Seated_Cable_Rows"]),
    ("lat-pulldown", "355/f4e760e3-bc34-4aa1-a1b4-650a07338377.mp4", "wide overhand pulldown", 6.2, 1.3, (0, 0, 0.84375),
     "d8b3c0d335ca59231425733271a2bda5cfbf8d90df0d315c40f390ef5b92d335",
     ["Lat Pulldown", "Wide-Grip_Lat_Pulldown"]),
    ("back-squat", "615/341081aa-218d-4011-8e71-fe3ffde3a20e.mp4", "barbell back squat", 5.1, 1.9, (0.05, 0, 0.84375),
     "791ad105d37d5d20ab58d3ebba5e53b6e7c6db1608fe1c3547f2ce8b260df675",
     ["Back Squat", "Barbell_Squat"]),
    ("bench-press", "73/47859f3d-7cba-4faf-8ce5-62508fa97e20.MP4", "barbell bench press", 19.7, 1.4, (0, 0, 0.8),
     "1437d35d3eabf9caed6ad1ba51a34932410672da28fe7e19207bcac35d57d482",
     ["Bench Press", "Barbell_Bench_Press_-_Medium_Grip"]),
    ("leg-press", "371/01bbfa4a-634b-483c-a111-9e5cd904832a.mp4", "leg press", 9.5, 1.5, (0.05, 0, 0.84375),
     "8767c89ff8c083c50647f0601bf885d602baba75c18afb82ed28d0f777c8d7e3",
     ["Leg Press"]),
    ("bent-over-row", "83/3719fa1a-33f3-44f8-a521-44f26731f7cf.mp4", "barbell bent-over row", 5.3, 0.85, (0.1, 0, 0.84375),
     "a6b35c4cfb3832035904e38fd91c8b6bb12ee4a4e99463ec29de6242368b221e",
     ["Bent-over Row", "Bent_Over_Barbell_Row"]),
    ("incline-db-press", "537/e8987644-a057-43e4-a404-b9794dfe23ad.mp4", "incline dumbbell press", 9.1, 1.3, (0.12, 0, 0.84375),
     "29da7d01daebe8d8e9be21a3df08d5b35bf4301613ee3e41b6fcd3c82e6890d9",
     ["Incline Dumbbell Press", "30° Incline DB Press"]),
    ("seated-db-press", "567/ba7c85db-40f6-4dde-87f2-c44bc4ff2616.mp4", "seated dumbbell press", 9.5, 1.0, (0, 0, 0.78),
     "0ee20243c4dc37332547186212425c2e2f94cf2ccc7a13aab78ae97164453f7a",
     ["Seated Dumbbell Press"], [(0.565, 0.37, 0.058, 0.18)]),
    ("pushdown", "660/be6eded8-0bbb-4590-8240-07fc3f1fee36.MP4", "cable pushdown with a bar", 7.0, 0.9, (0, 0.04, 0.76),
     "03da9fabb6eec6f4033d2da9f3fd14b2e88732b7c1204d203aa0060531e44ce9",
     ["Triceps Pushdown"], [(0.73, 0.22, 0.045, 0.34)]),
    ("barbell-rdl", "507/d665fe2c-ffc7-4479-af26-39a579593fa2.mp4", "Romanian deadlift with a barbell", 9.9, 2.2, (0.1, 0, 0.84375),
     "c42f1412f3676e82ac3665a1fbf9a9cedf0ca89b9d683ef8f437e2be88ecce9b",
     ["Romanian Deadlift"]),
    ("dumbbell-row", "81/e77555c7-8165-44c9-904d-2007471d8232.mp4", "one-arm dumbbell row", 4.2, 1.3, (0.05, 0, 0.84375),
     "0acc0a8e4c46b9eef921cdcd3eff27e941c54527e69785aabef8516b55a85614",
     ["One-Arm Dumbbell Row"]),
    ("dumbbell-press", "75/9b11376f-ba10-4e74-b43d-fd22a077e960.mp4", "flat dumbbell press", 1.5, 1.6, (0.05, 0, 0.84375),
     "def6544034bbbf03243ac1a68f6754da693e6fe7edd9c671d38270ab6b5287ca",
     ["DB Chest Press", "Dumbbell_Bench_Press"]),
    ("seated-leg-curl", "366/b230ec0b-1c08-4578-9d27-7e7fd5ff6392.mp4", "seated leg curl", 10.6, 1.3, (0.06, 0, 0.8),
     "982f573754711ae6abc31a8f30afe56262ef534126fa88fc697f6c18060c9bf9",
     ["Seated Leg Curl", "Leg Curl"], [(0.795, 0.1, 0.15, 0.34), (0.725, 0.13, 0.05, 0.14)]),
    ("overhead-extension", "211/51160514-031e-45ef-a526-385b7d76dfbd.mp4", "dumbbell triceps extension", 5.2, 1.4, (0.16, 0.03, 0.58),
     "28361df834533fa1fac0bb416a9cb5d3273ef85ad87ae8c24d6790ebab2adea9",
     ["Dumbbell Triceps Extension"]),
    ("one-arm-pushdown", "1969/27402ef5-fc94-4302-a913-f6dc17dec9a5.MP4", "one-arm cable pushdown", 10.8, 0.8, (0.05, 0, 0.84375),
     "2f4cac58d103ee7a568259841a096aa327322e0decdfb842f79775f52783da05",
     ["1-Arm Triceps Pushdown"]),
    ("pull-up", "475/11ab2a25-ca6b-481f-9161-1043c17e2534.mp4", "pull-up", 5.4, 1.7, (0.1, 0, 0.7),
     "5a3fb61c9d2b0c5e8f6fd77208728c84579c95ca0c2216fbe9e7eb7555201208",
     ["Pull-up", "Pullups"]),
    ("overhead-press", "687/736a5e12-013b-4fdc-a053-c855757f706d.mp4", "standing barbell press", 3.7, 0.65, (0.02, 0, 0.84375),
     "121697f22f24422039c966b443d226778ffde4ece4f99801f8fedee306028431",
     ["Overhead Press", "Standing_Military_Press"]),
    ("machine-press", "543/e21ae756-5ae8-4616-95d5-5f084b335db1.mp4", "machine shoulder press", 3.75, 0.9, (0.05, 0, 0.84375),
     "d32d533dc597a071abe2a2d478bf9a995a50a0389cafe6c96dd7672485b8564a",
     ["Machine Shoulder Press", "Machine_Shoulder_Military_Press"]),
    ("hip-thrust", "294/77b99a16-da82-4236-8f1c-54d51e8b9d57.mp4", "barbell hip thrust", 25.5, 0.7, (0.12, 0.12, 0.74),
     "f42d7b5df82c3c3f7b6676a0fac66d4328a733668ef38541fbe4e7ddd6f6737c",
     ["Hip Thrust", "Barbell_Hip_Thrust"]),
    ("calf-raise", "622/1eb8afcb-4c81-49d1-87be-bccec261473e.mp4", "standing calf raise", 2.5, 1.1, (0.1, 0, 0.84375),
     "6ed1076e799cf0411fce32a83dc6fffeca668f33336e10c2319aa1558ca5aba0",
     ["Calf Raise"]),
]

MOVE_CLIPS = [Clip(*c) for c in PEXELS_CLIPS] + [
    Clip(key, int(file.split("/")[0]), file, WGER_AUTHOR, what, start, length, names, crop, sha, *blur)
    for key, file, what, start, length, crop, sha, names, *blur in WGER_CLIPS
]


def _names():
    from content.move_photos import MOVE_PHOTO_GROUPS

    by_photo = {pid: names for pid, _, _, names in MOVE_PHOTO_GROUPS}
    out = {}
    for clip in MOVE_CLIPS:
        for n in clip.names:
            for name in by_photo[n] if isinstance(n, int) else [n]:
                out[name] = clip.key
    return out


MOVE_CLIP_KEYS = _names()
VIDEOGRAPHERS = sorted({c.by for c in MOVE_CLIPS if not c.wger})
# The list behind "Exercise clips" in Settings > About: move and wger exercise.
WGER_CREDITS = sorted([c.names[0], c.id] for c in MOVE_CLIPS if c.wger)
