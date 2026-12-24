# Dedicated cardio, separate from padel and the lifting rotation. Doesn't
# advance the gym/home Upper-Lower counter (training_counter.py scopes to
# "gym"/"home" only).

CARDIO_SESSION = {
    "label": "Incline Treadmill Walk",
    "target": "20-25 min. You can still talk; it is not a jog.",
    # Shown as tags: speed, incline, effort (20 characters at most).
    "tags": ["5.5-6.5 km/h", "8-12% incline", "effort 6/10"],
    "frequency_note": "Aim for 2x/week, on non-lifting days or tacked onto the end of a lifting session.",
    "warmup": ["2 min flat walk (0% incline) to ease in"],
    "cooldown": ["2-3 min flat walk to bring your heart rate back down"],
}

ALTERNATIVES = [
    "Stationary bike, moderate resistance, same time and effort",
    "Rowing machine, steady pace, same time and effort",
    "Elliptical, moderate resistance, same time and effort",
    "Outdoor brisk walk on a hilly route, same time and effort",
]
