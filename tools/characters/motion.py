"""Authoring poses for the guru and officer rigs (+Y up, +Z forward).

clips(kind) returns {name: (seconds, [(seconds, local XYZ degrees, local
translation offsets in metres), ...])}. The bind pose supplies missing bones.
"""

from math import ceil


ZERO = (0, 0, 0)
BIND = ({}, {})


def _pose(base, *limbs, shift=None, **body):
    rotations, translations = base
    result = rotations.copy()
    for limb in limbs:
        result.update(limb)
    result.update(body)
    return result, translations if shift is None else {"Hips": shift}


def _limb(side, names, angles):
    # Limb poses are written for the positive-X (left) half of the rig.
    sign = 1 if side == "Left" else -1
    return {side + bone: (x, sign * y, sign * z)
            for bone, (x, y, z) in zip(names, angles)}


def _arm(side, upper, elbow, hand=ZERO):
    return _limb(side, ("Arm", "ForeArm", "Hand"), (upper, elbow, hand))


def _leg(side, thigh, shin, ankle):
    return _limb(side, ("UpLeg", "Leg", "Foot"), (thigh, shin, ankle))


def _tangent(before, after, width_before, width_after):
    # Monotone cubic through the authored silhouettes. Pause at a turnaround
    # rather than overshooting a planted foot or the lowest point of a fall.
    if before * after <= 0:
        return 0
    w1, w2 = 2 * width_after + width_before, width_after + 2 * width_before
    return (w1 + w2) / (w1 / before + w2 / after)


def _clip(duration, keys, loop=False):
    """Keep the contact frames exact, sampling soft arcs between them."""
    frames = []
    times = [key[0] for key in keys]
    poses = [key[1] for key in keys]
    widths = [b - a for a, b in zip(times, times[1:])]
    for i, width in enumerate(widths):
        count = ceil(width * duration * 16)
        for j in range(count):
            u = j / count
            # Exact keys also keep sparse authored bone defaults intact.
            if j == 0:
                frames.append((round(times[i] * duration, 6), *poses[i]))
                continue
            a, b = poses[i], poses[i + 1]
            prev = i - 1 if i > 0 else len(widths) - 1 if loop else None
            nxt = i + 1 if i + 1 < len(widths) else 0 if loop else None
            sample = [{}, {}]
            for channel in (0, 1):
                bones = a[channel].keys() | b[channel].keys()
                for bone in sorted(bones):
                    left = a[channel].get(bone, ZERO)
                    right = b[channel].get(bone, ZERO)
                    values = []
                    for axis, (v0, v1) in enumerate(zip(left, right)):
                        secant = (v1 - v0) / width
                        m0 = m1 = 0
                        if prev is not None:
                            vp = poses[prev][channel].get(bone, ZERO)[axis]
                            m0 = _tangent((v0 - vp) / widths[prev], secant, widths[prev], width)
                        if nxt is not None:
                            vn = poses[nxt + 1][channel].get(bone, ZERO)[axis]
                            m1 = _tangent(secant, (vn - v1) / widths[nxt], width, widths[nxt])
                        v = v0 + (v1 - v0) * u * u * (3 - 2 * u)
                        v += width * u * (1 - u) * ((1 - u) * m0 - u * m1)
                        values.append(round(v, 6))
                    sample[channel][bone] = tuple(values)
            frames.append((round((times[i] + u * width) * duration, 6), *sample))
    frames.append((duration, *poses[-1]))
    return duration, frames


def _stance(guru):
    if guru:
        return _pose(BIND, _arm("Left", (-29, -14, 21), (-88, -12, -12), (8, -10, 5)),
                     _arm("Right", (-36, -10, 11), (-111, -15, -7), (4, 12, 0)),
                     _leg("Left", (-19, 3, 6), (30, 0, 0), (-14, -3, -5)),
                     _leg("Right", (3, 12, 9), (14, 0, 0), (-19, -8, -8)),
                     shift=(.014, -.024, 0), Hips=(2, -8, -2), Spine=(4, 2, 3),
                     Chest=(-3, -6, -5), Neck=(-4, 8, 3), Head=(-3, 4, 4))
    return _pose(BIND, _arm("Left", (-43, -12, 9), (-102, -16, -9), (4, 0, -2)),
                 _arm("Right", (-38, -13, 7), (-109, -14, -7), (1, 0, 0)),
                 _leg("Left", (-12, 2, 5), (20, 0, 0), (-11, -2, -4)),
                 _leg("Right", (1, 7, 6), (11, 0, 0), (-15, -4, -5)),
                 shift=(0, -.015, 0), Hips=(2, -5, 0), Spine=(3, 0, 0),
                 Chest=(-2, -4, 0), Neck=(-3, 5, 0), Head=(4, 3, 0))


def _run(guru):
    # Contact, compression, foot under pelvis, toe-off / air. Advance in
    # place; the game supplies travel. The opposite elbow leads the knee.
    gait = [
        ((-42, 2, 5), (21, 0, 0), (13, 0, -4), (25, -2, 7), (63, 0, 0), (-24, 0, -6)),
        ((-31, 1, 3), (47, 0, 0), (-22, 0, -2), (21, 0, 7), (89, 0, 0), (-25, 0, -5)),
        ((-7, 0, 3), (25, 0, 0), (-18, 0, -1), (-15, 2, 6), (93, 0, 0), (-22, 0, -4)),
        ((21, -2, 5), (18, 0, 0), (4, 0, -4), (-51, 2, 4), (57, 0, 0), (-8, 0, -3)),
    ]
    arm_swing = [(27, -54), (22, -47), (2, -18), (-41, 21)]
    ys = (.003, -.046, -.023, .029) if guru else (-.005, -.038, -.018, .016)
    keys = []
    for half, (front, back) in enumerate((("Left", "Right"), ("Right", "Left"))):
        sign = 1 if half == 0 else -1
        for i, phase in enumerate((0, .12, .26, .40)):
            uf, sf, af, ub, sb, ab = gait[i]
            rear, lead = arm_swing[i]
            if not guru:
                # Shorter stride and tightly tucked elbows beneath the tunic.
                uf, ub = (uf[0] * .83, uf[1], 3), (ub[0] * .83, ub[1], 4)
                sb = (sb[0] * .88, 0, 0)
            twist = (9, 8, 1, -7)[i] * sign
            tilt = (3, 5, 2, -1)[i] * sign
            pose = _pose(BIND, _leg(front, uf, sf, af), _leg(back, ub, sb, ab),
                         _arm(front, (rear, -7, 19 if guru else 7), (-66 if guru else -82, -5, -4), (8, 0, 0)),
                         _arm(back, (lead, -10, 13 if guru else 6), (-84 if guru else -96, -6, -4), (-4, 0, 0)),
                         Hips=(5, -twist, -tilt), Spine=(7 if guru else 4, twist * .72, tilt * .7),
                         Chest=(2, twist * 1.23, tilt), Neck=(-8, -twist * .64, -tilt * .7),
                         Head=(-4 if guru else -2, -twist * .34, -tilt * .42),
                         shift=(sign * (0, .021, .017, .005)[i], ys[i], (0, .009, .004, -.006)[i]))
            keys.append((half * .5 + phase, pose))
    return _clip(.72 if guru else .64, [*keys, (1, keys[0][1])], loop=True)


def _presence(guru, guard):
    # The pitchman presents his palm to an imaginary customer. The officer
    # holds a measured stop, checks the space, then delivers a short command.
    if guru:
        rest = _pose(guard, _arm("Left", (-8, 1, 15), (-28, -3, -5)),
                     _arm("Right", (-17, -11, 10), (-64, -18, -8), (7, 14, 0)),
                     Head=(-3, -7, 3))
        inhale = _pose(rest, Chest=(-7, 9, -6), Head=(-11, -9, 2))
        palm = _pose(rest, _arm("Right", (-55, 15, 30), (-55, -28, 1), (21, 38, 18)),
                     Chest=(1, 16, 7), Head=(-5, -15, -4), shift=(-.019, -.018, .02))
        point = _pose(palm, _arm("Right", (-88, -18, 14), (-12, 4, 2), (-9, 10, -12)),
                      _arm("Left", (0, 5, 33), (-33, 2, 1)), Chest=(8, 22, 4), Head=(4, -19, -2))
        aside = _pose(rest, _arm("Left", (-40, 3, 31), (-61, 9, -6), (14, 30, 15)),
                      Chest=(0, -16, -5), Head=(-3, 12, 6))
        cup = _pose(rest, _arm("Right", (-52, -28, 19), (-115, -28, -5), (17, 2, -10)),
                    _arm("Left", (-35, -22, 32), (-112, -33, -4), (14, -12, -2)),
                    Chest=(-5, 2, 0), Head=(-12, -2, -2))
        call = _pose(cup, Spine=(12, 1, 0), Chest=(3, -5, -2), Head=(-5, 4, 2), shift=(0, -.032, .035))
        celebrate = _pose(rest, _arm("Left", (-98, 4, 51), (-47, 21, -6), (17, 5, 12)),
                          _arm("Right", (-108, 9, 55), (-56, 9, -7), (10, 2, 6)),
                          Spine=(-3, 5, 1), Chest=(-8, -9, -3), Head=(-12, 7, 4))
        applause = _pose(celebrate, _arm("Right", (-98, -23, 30), (-74, -10, -14), (3, 5, 10)),
                         Chest=(-3, -18, 6), Head=(-6, 15, -9), shift=(.033, -.024, 0))
        breath = _pose(guard, _arm("Left", (-34, -9, 24), (-85, -13, -8), (10, -14, 7)),
                       Chest=(-6, -10, -1), Neck=(-1, 9, 0), Head=(-7, 9, 4), shift=(.033, -.014, -.004))
        settle = _pose(guard, Spine=(5, 5, 2), Chest=(-2, -3, -8), Head=(1, -3, 5), shift=(-.009, -.032, .005))
        cast_keys = [(0, rest), (.19, inhale), (.36, palm), (.55, point), (.68, point), (.83, palm), (1, rest)]
        talk_keys = [(0, rest), (.13, palm), (.27, aside), (.42, rest), (.58, aside), (.72, palm), (.84, inhale), (1, rest)]
    else:
        rest = _pose(guard, _arm("Left", (0, 2, 7), (-21, -4, -4)),
                     _arm("Right", (-10, -9, 6), (-56, -18, -7)), Hips=(0, -3, 0), Head=(0, 1, 0))
        inhale = _pose(rest, Chest=(-5, -6, 0), Neck=(-2, 6, 0), Head=(-4, 5, -2))
        palm = _pose(rest, _arm("Left", (-51, -5, 12), (-75, -10, -2), (-26, -5, 1)),
                     Chest=(0, -8, 0), Head=(0, 6, -1))
        point = _pose(palm, _arm("Left", (-88, -13, 4), (-9, -2, -2), (-54, 1, -3)),
                      Spine=(6, 0, 0), Chest=(1, -12, 1), Head=(1, 11, -2), shift=(.009, -.023, .018))
        aside = _pose(rest, _arm("Right", (-36, -11, 16), (-65, -15, -2), (7, 8, -2)),
                      Chest=(0, 9, -1), Head=(3, -9, 1))
        cup = _pose(rest, _arm("Right", (-34, -14, 12), (-118, -25, -13), (9, -8, 0)),
                    Chest=(-5, -5, 0), Head=(-4, 12, -6))
        call = _pose(cup, _arm("Left", (-67, 0, 8), (-15, 0, -3), (-29, 0, 1)),
                     Chest=(6, -13, 0), Head=(1, 15, -4), shift=(0, -.022, .019))
        celebrate = _pose(rest, _arm("Right", (-63, -5, 24), (-99, -29, -21), (0, -9, -4)),
                          Spine=(0, 0, 0), Chest=(-4, 2, 0), Head=(-4, -2, 0))
        applause = _pose(celebrate, Head=(2, 3, -1), Chest=(-2, 0, 0), shift=(0, -.011, 0))
        breath = _pose(guard, _arm("Right", (-41, -13, 7), (-111, -14, -7)),
                       Chest=(-5, -5, 1), Neck=(-2, 5, 0), Head=(3, 4, 0), shift=(-.007, -.009, 0))
        settle = _pose(guard, Chest=(0, -2, -1), Head=(5, 0, 1), shift=(.006, -.023, .003))
        cast_keys = [(0, rest), (.16, inhale), (.26, palm), (.42, point), (.70, point), (.84, palm), (1, rest)]
        talk_keys = [(0, rest), (.14, aside), (.28, aside), (.42, rest), (.58, palm), (.73, palm), (.84, inhale), (1, rest)]
    return {
        "idle_fight": _clip(2, [(0, guard), (.26, breath), (.62, settle), (.83, guard), (1, guard)], loop=True),
        "talk": _clip(2.4, talk_keys, loop=True),
        "cast": _clip(1, cast_keys),
        "shout": _clip(1, [(0, rest), (.20, inhale), (.36, cup), (.52, call), (.67, call), (.82, cup), (1, rest)]),
        "win": _clip(2, [(0, rest), (.15, inhale), (.35, celebrate), (.54, applause), (.65, celebrate), (.78, celebrate), (1, rest)], loop=True),
    }


def _attacks(guru, guard):
    # A left-hand feint frames the guru's wide right-hand flourish. The
    # officer moves along the centre line with his free hand at his chin.
    jab_load = _pose(guard, _arm("Left", (-19 if guru else -37, -9, 18 if guru else 8), (-108, -16, -10)),
                     Chest=(-4, 2, -3), Head=(-2, 0, 2))
    jab = _pose(guard, _arm("Left", (-95, -4, 7), (-8, -12, -2), (0, 3, -4)),
                Hips=(3, -11, 0), Spine=(5, -5, 1), Chest=(1, -12 if guru else -8, 3),
                Neck=(-4, 12, -2), Head=(-2, 11, 0), shift=(.022, -.021, .036))
    cross_load = _pose(guard, _arm("Right", (-16 if guru else -29, -6, 26 if guru else 10), (-110, -18, -10)),
                       Hips=(2, -12, -1), Chest=(-4, -20 if guru else -12, -4), Head=(2, 13, 2),
                       shift=(-.021, -.039, -.021))
    cross = _pose(guard, _arm("Right", (-100, -4, 9), (-9, -8, -2), (1, 4, 3)),
                  _arm("Left", (-34, -21, 9), (-123, -22, -8)), Hips=(5, 11, 0),
                  Spine=(4, 8, -2), Chest=(3, 13 if guru else 9, -5),
                  Neck=(-6, -16, 2), Head=(-2, -10, 1), shift=(.017, -.027, .044))
    hook_load = _pose(guard, _arm("Left", (-35, 12, 57 if guru else 38), (-71, -6, -3)),
                      Hips=(3, 10, 3), Chest=(-3, 14 if guru else 8, 6), Head=(-1, -18, -5),
                      shift=(-.022, -.056, -.011))
    hook_arc = _pose(hook_load, _arm("Left", (-69, 9, 56 if guru else 36), (-76, -27, -19)),
                     Spine=(5, -8, 3), Chest=(4, -13, 2), shift=(0, -.047, .012))
    hook = _pose(guard, _arm("Left", (-92, -8, 46 if guru else 29), (-55, -41, -29), (0, -9, -7)),
                 Hips=(4, -14, -2), Spine=(6, -10, 2), Chest=(2, -17 if guru else -12, 4),
                 Neck=(-5, 18, -2), Head=(2, 16, -1), shift=(.034, -.034, .034))
    if guru:
        wind = _pose(guard, _arm("Right", (-39, 23, 58), (-107, 9, -4), (17, 12, 11)),
                     _arm("Left", (-61, -18, 26), (-40, 3, -8), (10, -10, 4)), Hips=(4, -12, -5),
                     Chest=(-11, -17, -8), Head=(2, 24, 7), shift=(-.048, -.057, -.014))
        heavy = _pose(cross, _arm("Right", (-109, -11, 30), (-14, -14, -8), (-6, 9, 3)),
                      Chest=(13, 20, -10), Head=(-4, -17, 7), shift=(.026, -.046, .049))
    else:
        wind = _pose(guard, _arm("Right", (-12, 4, 18), (-97, -12, -4)),
                     _arm("Left", (-52, -17, 10), (-106, -15, -9)), Hips=(5, -13, 1),
                     Spine=(8, -3, 4), Chest=(2, -9, 4), Head=(1, 19, -5), shift=(-.032, -.078, -.015))
        heavy = _pose(cross, _arm("Right", (-101, -9, 12), (-22, -8, -4)),
                      Spine=(-4, 11, -4), Chest=(-4, 16, -5), Head=(3, -19, 4), shift=(.02, -.009, .043))
    open_hand = _pose(guard, _arm("Left", (-55, 6, 32 if guru else 15), (-62, -12, -6)),
                      _arm("Right", (-39, -2, 27 if guru else 13), (-107, -11, -6)),
                      Hips=(4, -8, -4), Chest=(-4, -4, 4), shift=(.031, -.05, -.006))
    chamber = _pose(open_hand, _leg("Right", (-50, 5, 8), (78, 0, -2), (-14, 0, -3)),
                    _leg("Left", (-11, 3, 5), (19, 0, 0), (-10, -4, -3)),
                    Hips=(2, 1, -5), Chest=(-5, 5, 6), shift=(.051, -.031, .002))
    knee = _pose(chamber, _leg("Right", (-94 if guru else -87, 3, 6), (116, 0, -3), (-11, -4, -3)),
                 _arm("Left", (-59, 6, 43 if guru else 16), (-68, -12, -11)),
                 _arm("Right", (4, 0, 28 if guru else 13), (-73, -11, -6)),
                 Hips=(-1, 8, -6), Chest=(8, 8, 6), Head=(-4, -12, -3), shift=(.062, -.012, .025))
    low = _pose(chamber, _leg("Right", (-60 if guru else -54, -3, 8), (14, 2, -4), (-9, -2, -3)),
                _arm("Left", (-66, 1, 39 if guru else 16), (-57, -3, -5)),
                Hips=(-2, 13, -5), Chest=(-6, -5, 7), Head=(6, -7, -3), shift=(.058, -.025, .003))
    high = _pose(knee, _leg("Right", (-93 if guru else -83, 0, 9), (18, -3, -2), (-4, 0, -3)),
                 Hips=(-4, 11, -7), Chest=(-9, -7, 10), Neck=(6, -7, -5),
                 shift=(.07, -.012, -.005))
    return {
        "jab": _clip(1, [(0, guard), (.21 if guru else .16, jab_load), (.4266667, jab), (.48, jab), (.72, jab_load), (1, guard)]),
        "cross": _clip(1, [(0, guard), (.22 if guru else .17, cross_load), (.4142857, cross), (.48, cross), (.79, jab_load), (1, guard)]),
        "hook": _clip(1, [(0, guard), (.21, hook_load), (.35, hook_arc), (.5098039, hook), (.61, hook), (1, guard)]),
        "heavy_wind": _clip(1, [(0, guard), (.29, cross_load), (.69 if guru else .57, wind), (1, wind)]),
        "heavy": _clip(1, [(0, wind), (.06, wind), (.25, heavy), (.37, heavy), (.73, cross_load), (1, guard)]),
        "knee": _clip(1, [(0, guard), (.17, open_hand), (.39, chamber), (.5714286, knee), (.63, knee), (.81, chamber), (1, guard)]),
        "low": _clip(1, [(0, guard), (.17, open_hand), (.33, chamber), (.5098039, low), (.59, low), (.75, chamber), (1, guard)]),
        "super": _clip(1, [(0, guard), (.04, jab_load), (.12, jab), (.25, cross_load), (.3733333, cross),
                           (.49, hook_load), (.6266667, hook), (.75, cross_load), (.88, heavy), (1, guard)]),
        "super_fin": _clip(1, [(0, guard), (.13, open_hand), (.28, chamber), (.4416667, high), (.52, high), (.75, chamber), (1, guard)]),
    }


def _defence(guru, guard):
    if guru:
        # One palm over the brow; for a moment he peeks under it.
        shield = _pose(guard, _arm("Left", (-118, -40, 15), (-112, -26, -24), (4, 16, -8)),
                       _arm("Right", (-107, -22, -30), (-97, -29, -32), (8, 10, 7)),
                       Hips=(5, -8, 1), Spine=(9, -4, 1), Chest=(5, -9, 7),
                       Neck=(0, 9, -4), Head=(10, 6, -4), shift=(-.015, -.057, -.019))
        glance = _pose(shield, _arm("Left", (-109, -34, 26), (-105, -28, -22), (4, 16, -8)),
                       Chest=(3, -13, 9), Head=(-1, 17, -4), shift=(-.022, -.051, -.017))
        slip = _pose(guard, _arm("Left", (-20, 12, 45), (-75, -9, -7)),
                     _arm("Right", (-40, -18, 13), (-122, -24, -11)), Hips=(6, 8, 5),
                     Spine=(6, 5, 16), Chest=(-9, 14, 14), Neck=(-4, -12, -11),
                     Head=(-6, -9, -9), shift=(-.077, -.072, -.021))
        flinch = _pose(guard, _arm("Left", (-26, 12, 49), (-68, -9, -7)),
                       _arm("Right", (-18, 9, 35), (-75, -15, -5)), Hips=(1, 4, 1),
                       Spine=(-9, 6, 3), Chest=(-15, 17, 6), Neck=(-12, 7, 6),
                       Head=(-11, 9, 5), shift=(-.036, -.051, -.045))
    else:
        shield = _pose(guard, _arm("Left", (-101, -31, -12), (-124, -24, -19), (2, 4, -3)),
                       _arm("Right", (-102, -28, -19), (-112, -23, -24), (2, 3, -3)),
                       Hips=(4, -6, 0), Spine=(9, 0, 0), Chest=(6, -3, 0),
                       Neck=(1, 5, 0), Head=(7, 3, 0), shift=(0, -.046, -.018))
        glance = _pose(shield, Chest=(3, -6, -2), Head=(5, 8, 2), shift=(.006, -.04, -.013))
        slip = _pose(guard, _arm("Left", (-39, -17, 12), (-112, -13, -9)),
                     _arm("Right", (-46, -18, 10), (-118, -19, -10)), Hips=(7, -5, -3),
                     Spine=(12, -6, -10), Chest=(6, -10, -8), Neck=(-5, 9, 6),
                     Head=(3, 6, 5), shift=(.055, -.084, -.019))
        flinch = _pose(guard, _arm("Left", (-26, -3, 19), (-90, -12, -6)),
                       _arm("Right", (-37, -8, 14), (-105, -12, -4)), Hips=(2, -3, 1),
                       Spine=(-8, 1, -2), Chest=(-12, 9, -4), Neck=(-10, 6, -2),
                       Head=(-7, 6, -3), shift=(-.018, -.035, -.034))
    recoil = _pose(guard, Chest=(-9 if guru else -7, 9, 3), Neck=(-7, 5, 2),
                   Head=(-5, 4, 1), shift=(-.009, -.026, -.023))
    gather = _pose(guard, Spine=(8, 2, 1), Chest=(3, 2, 2), Head=(7, -2, -1), shift=(0, -.044, -.005))
    return {
        "block_in": _clip(1, [(0, guard), (.47, gather), (.83, shield), (1, shield)]),
        "block_hold": _clip(1, [(0, shield), (.36, glance), (.66, glance), (1, shield)], loop=True),
        "block_out": _clip(1, [(0, shield), (.19, glance), (.62, gather), (1, guard)]),
        "dodge": _clip(1, [(0, guard), (.15, gather), (.36, slip), (.51, slip), (.76, gather), (1, guard)]),
        "hit": _clip(1, [(0, guard), (.11, recoil), (.24, flinch), (.39, flinch), (.75, gather), (1, guard)]),
        "recoil": _clip(1, [(0, guard), (.16, recoil), (.33, recoil), (.66, gather), (1, guard)]),
    }


def _fall(guru, guard):
    # Lose balance, fold the knees, contact, shoulder/head settle. Keep the
    # terminal pose at the lowest hip key so the game's KO freeze finds it.
    tip_keys = []
    contact_keys = []
    if guru:
        startle = _pose(guard, _arm("Left", (-60, 8, 39), (-53, -4, -3)),
                        _arm("Right", (-27, 7, 43), (-61, -5, -3)),
                        Hips=(-8, 6, 3), Chest=(-11, 13, 7), Head=(-13, -9, -5), shift=(.005, .01, 0))
        buckle = _pose(startle, _leg("Left", (-32, 5, 12), (54, 0, 0), (-16, -3, -6)),
                       _leg("Right", (-49, 2, 10), (60, 0, 0), (-11, -2, -5)),
                       _arm("Left", (-88, 12, 55), (-32, 0, -3)), Hips=(-28, 6, 8),
                       Chest=(-6, 5, 1), Head=(11, -7, -4), shift=(-.012, -.13, -.021))
        fall = _pose(buckle, _leg("Left", (-28, 3, 12), (34, 0, 0), (-8, 0, -4)),
                     _leg("Right", (-43, 4, 8), (44, 0, 0), (-12, 0, -5)),
                     _arm("Right", (-44, 3, 66), (-38, 0, -3)), Hips=(-64, 2, 9),
                     Spine=(-2, 2, 1), Chest=(-3, 2, -2), Head=(14, -3, 0), shift=(-.025, -.48, -.057))
        floor = _pose(BIND, _arm("Left", (-8, 2, 70), (-17, 8, -2), (6, 0, 4)),
                      _arm("Right", (2, -5, 43), (-28, -17, 8), (4, 5, -6)),
                      _leg("Left", (-5, 8, 12), (7, 0, -1), (-5, 0, -6)),
                      _leg("Right", (-16, 6, 7), (18, 0, 0), (-9, 1, -8)),
                      Hips=(-90, 2, 0), Spine=(1, 0, 0), Chest=(1, -3, 0),
                      Neck=(1, 6, -2), Head=(2, 14, -5), shift=(-.025, -.749, -.075))
        landing = _pose(floor, Hips=(-84, 2, 0), Chest=(1, -4, 2), Head=(13, 9, -4),
                        shift=(-.025, -.694, -.071))
    else:
        # Falls to his right. One hand braces, the other stays near the belt.
        startle = _pose(guard, _arm("Right", (-15, 2, 27), (-51, -9, 3)),
                        Hips=(-4, -2, 7), Chest=(-7, 0, 8), Head=(-7, 9, 6), shift=(-.012, .025, 0))
        buckle = _pose(startle, _leg("Left", (-42, 0, 14), (65, 0, 0), (-18, 0, -4)),
                       _leg("Right", (-38, -2, 9), (78, 0, 0), (-27, -3, -4)),
                       _arm("Right", (-22, 2, 46), (-29, 0, 1)), Hips=(-11, -3, 28),
                       Chest=(4, 4, 6), Head=(8, 5, -4), shift=(-.035, -.15, .007))
        fall = _pose(buckle, _leg("Left", (-27, 3, 10), (45, 0, 0), (-13, 0, -2)),
                     _leg("Right", (-18, 1, 1), (34, 0, 0), (-11, 0, 0)),
                     _arm("Right", (-43, 4, 30), (-44, 0, 1)), Hips=(-25, -3, 68),
                     Chest=(1, 1, 3), Head=(13, 4, -15), shift=(-.069, -.44, .011))
        floor = _pose(BIND, _arm("Right", (-5, 0, -8), (-38, -4, 0), (8, -2, 4)),
                      _arm("Left", (-58, -24, -33), (-60, -13, -10), (3, -7, 1)),
                      _leg("Right", (-18, 0, -4), (33, 0, 0), (-14, 0, -2)),
                      _leg("Left", (-36, -3, -19), (51, -2, -3), (-14, 2, -2)),
                      Hips=(-48, 0, 94), Spine=(2, 0, -2), Chest=(2, 4, -3),
                      Neck=(5, 2, -3), Head=(2, 4, 0), shift=(-.085, -.659, .01))
        landing = _pose(floor, Hips=(-39, 0, 88), Chest=(3, 5, -2), Head=(6, 7, -9),
                        shift=(-.083, -.64, .012))
        # The outside boot carries his weight until the right elbow lands.
        # These centres of mass lie off the straight line between poses.
        def midway(first, second, shift):
            turns = {}
            for bone in first[0].keys() | second[0].keys():
                a, b = first[0].get(bone, ZERO), second[0].get(bone, ZERO)
                turns[bone] = tuple((x + y) * .5 for x, y in zip(a, b))
            return turns, {"Hips": shift}

        tip_keys = [(.45, midway(buckle, fall, (-.053, -.192, .009)))]
        contact_keys = [(.67, midway(fall, landing, (-.078, -.599, .012)))]
    return _clip(1, [(0, guard), (.13, startle), (.33, buckle), *tip_keys,
                     (.57, fall), *contact_keys, (.77, landing), (.93, floor), (1, floor)])


def clips(kind):
    """Build the clips for 'guru' or 'officer'; poses use the shared bind rig."""
    if kind not in ("guru", "officer"):
        raise ValueError(f"Unknown character kind: {kind!r}")
    guru = kind == "guru"
    guard = _stance(guru)
    return {
        "run": _run(guru),
        **_presence(guru, guard),
        **_attacks(guru, guard),
        **_defence(guru, guard),
        "ko": _fall(guru, guard),
    }
