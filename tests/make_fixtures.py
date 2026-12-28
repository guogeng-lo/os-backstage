# OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt
import json
import random
from collections import OrderedDict, deque
from itertools import combinations, permutations, product


def schedule(jobs, algo, quantum, new_first, cost):
    order = sorted(jobs, key=lambda job: job["arrival"])
    left = {job["id"]: job["burst"] for job in jobs}
    first, finish, queue = {}, {}, []
    pointer, time, last, switches = 0, 0, None, 0

    def admit(limit):
        nonlocal pointer
        while pointer < len(order) and order[pointer]["arrival"] <= limit:
            queue.append(order[pointer]["id"])
            pointer += 1

    def take():
        if algo in ("SJF", "SRTF"):
            return queue.pop(min(range(len(queue)), key=lambda i: (left[queue[i]], i)))
        return queue.pop(0)

    admit(0)
    while queue or pointer < len(order):
        if not queue:
            time = order[pointer]["arrival"]
            admit(time)
            continue
        current = take()
        if last is not None and last != current:
            switches += 1
            time += cost
            admit(time)
            while algo == "SRTF" and queue and min(left[job] for job in queue) < left[current]:
                queue.append(current)
                current = take()
                switches += 1
                time += cost
                admit(time)
        last = current
        first.setdefault(current, time)
        if algo == "SRTF":
            while left[current] > 0:
                arrival = order[pointer]["arrival"] if pointer < len(order) else None
                if arrival is None or arrival >= time + left[current]:
                    time += left[current]
                    left[current] = 0
                else:
                    left[current] -= arrival - time
                    time = arrival
                    admit(time)
                    if min(left[job] for job in queue) < left[current]:
                        queue.append(current)
                        break
            if left[current] == 0:
                finish[current] = time
                admit(time)
            continue
        run = min(quantum, left[current]) if algo == "RR" else left[current]
        end = time + run
        left[current] -= run
        admit(end - 1)
        if left[current] == 0:
            finish[current] = end
        elif new_first:
            admit(end)
            queue.append(current)
        else:
            queue.append(current)
        admit(end)
        time = end

    rows = []
    for job in jobs:
        turnaround = finish[job["id"]] - job["arrival"]
        rows.append([job["id"], finish[job["id"]], turnaround, turnaround - job["burst"], first[job["id"]] - job["arrival"]])
    return {"rows": rows, "switches": switches, "total": time}


def fifo(pages, size):
    memory, line, out = set(), deque(), []
    for page in pages:
        evicted = None
        hit = page in memory
        if not hit:
            if len(memory) == size:
                evicted = line.popleft()
                memory.remove(evicted)
            memory.add(page)
            line.append(page)
        out.append([hit, evicted, sorted(memory)])
    return out


def lru(pages, size):
    memory, out = OrderedDict(), []
    for page in pages:
        evicted = None
        hit = page in memory
        if hit:
            memory.move_to_end(page)
        else:
            if len(memory) == size:
                evicted = memory.popitem(last=False)[0]
            memory[page] = True
        out.append([hit, evicted, sorted(memory)])
    return out


def opt(pages, size):
    memory, out = [], []
    for index, page in enumerate(pages):
        evicted = None
        hit = page in memory
        if not hit:
            if len(memory) == size:
                future = pages[index + 1:]
                never = [p for p in memory if p not in future]
                evicted = never[0] if never else max(memory, key=future.index)
                memory.remove(evicted)
            memory.append(page)
        out.append([hit, evicted, sorted(memory)])
    return out


def clock(pages, size):
    ring, bits, hand, out = [], {}, 0, []
    for page in pages:
        evicted = None
        hit = page in ring
        if hit:
            bits[page] = 1
        elif len(ring) < size:
            ring.append(page)
            bits[page] = 1
            hand = len(ring) % size
        else:
            while bits[ring[hand]]:
                bits[ring[hand]] = 0
                hand = (hand + 1) % size
            evicted = ring[hand]
            del bits[evicted]
            ring[hand] = page
            bits[page] = 1
            hand = (hand + 1) % size
        out.append([hit, evicted, sorted(ring)])
    return out


def increment_twice(order):
    counter, register, done = 0, {}, {1: 0, 2: 0}
    for thread in order:
        if done[thread] == 0:
            register[thread] = counter
        elif done[thread] == 1:
            register[thread] += 1
        else:
            counter = register[thread]
        done[thread] += 1
    return counter


class Person:
    def __init__(self, name, wants):
        self.name, self.wants, self.todo, self.mode = name, list(wants), list(wants), "run"


def hold_and_wait(plans, rule, presses):
    people = {i + 1: Person(i + 1, sorted(plan) if rule == "same" else plan) for i, plan in enumerate(plans)}
    holder, line, accepted, log = {}, [], [], []

    def mine(person):
        return {lock for lock, name in holder.items() if name == person.name}

    def everyone_can_finish(book):
        busy = [person for person in people.values() if person.mode != "done"]
        for order in permutations(busy):
            taken = dict(book)
            for person in order:
                if any(taken.get(lock, person.name) != person.name for lock in person.wants):
                    break
                taken = {lock: name for lock, name in taken.items() if name != person.name}
            else:
                return True
        return False

    def ask(person):
        wanted = list(person.todo) if rule == "all" else person.todo[:1]
        if any(lock in holder for lock in wanted):
            return False
        if rule == "bank" and not everyone_can_finish({**holder, **{lock: person.name for lock in wanted}}):
            return False
        for lock in wanted:
            holder[lock] = person.name
            person.todo.remove(lock)
        return True

    def drop(person):
        for lock in mine(person):
            del holder[lock]
        again = True
        while again:
            again = False
            for name in list(line):
                if ask(people[name]):
                    people[name].mode = "run"
                    line.remove(name)
                    again = True
                    break

    def circle(person):
        seen, at = [], person
        while at.mode == "wait" and at.name not in seen:
            seen.append(at.name)
            at = people[holder[at.todo[0]]]
        return at.name == person.name and len(seen) > 1

    for name in presses:
        person = people.get(name)
        if person is None or person.mode != "run":
            continue
        accepted.append(name)
        if not person.todo:
            person.mode = "done"
            drop(person)
        elif not ask(person):
            if rule == "back" and mine(person):
                person.todo = list(person.wants)
                drop(person)
            else:
                person.mode = "wait"
                line.append(name)
                if rule == "watch" and circle(person):
                    line.remove(name)
                    person.mode, person.todo = "run", list(person.wants)
                    drop(person)
        log.append([[holder.get(lock) for lock in range(len(plans))], sorted(line)])
    return {"order": accepted, "log": log, "done": sorted(person.name for person in people.values() if person.mode == "done")}


def film(net, total, slots, start):
    tray, coming, seen, wasted = deque(), 1, [], []
    link = list(net)
    while seen.count("w") + seen.count("s") + total > len(seen) and len(seen) < 40:
        now = len(seen) + 1
        if not any(link) and now > max(len(net), start + 1):
            break
        seen.append("s" if now <= start else tray.popleft() if tray else "w")
        up, link = link[0], link[1:] + link[:1]
        if not up or coming > total:
            continue
        if len(tray) == slots:
            wasted.append(now)
        else:
            tray.append(coming)
            coming += 1
    waits = "".join("w" if item == "w" else "." for item in seen)
    return [len([part for part in waits.split(".") if part]), waits.count("w"), len(seen), wasted, seen]


def slow_film(net, total, slots, start, each):
    tray, coming, left, seen, wasted, half = deque(), 1, each, [], [], []
    while sum(isinstance(item, int) for item in seen) < total and len(seen) < 40:
        now = len(seen) + 1
        if not any(net) and now > max(len(net), start + 1):
            break
        seen.append("s" if now <= start else tray.popleft() if tray else "w")
        if coming <= total and net[(now - 1) % len(net)]:
            if left > 1:
                left -= 1
                half.append(now)
            elif len(tray) < slots:
                tray.append(coming)
                coming, left = coming + 1, each
            else:
                wasted.append(now)
    turns = sum(1 for old, new in zip(["s"] + seen, seen) if new == "w" and old != "w")
    return [turns, seen.count("w"), len(seen), wasted, half, seen]


rng = random.Random(20261225)
schedules = []
for number in range(300):
    jobs = [{"id": "P%d" % (i + 1), "arrival": rng.randint(0, 12), "burst": rng.randint(1, 9)} for i in range(rng.randint(2, 8))]
    for algo in ("FCFS", "SJF", "SRTF", "RR"):
        quantum, new_first = rng.randint(1, 5), rng.random() < 0.5
        cost = rng.choice([0, 1, 2, 3])
        schedules.append({"jobs": jobs, "algo": algo, "quantum": quantum, "newFirst": new_first, "switchCost": cost,
                          "expected": schedule(jobs, algo, quantum, new_first, cost)})

paging = []
for number in range(200):
    pages = [rng.randint(0, rng.randint(2, 8)) for _ in range(rng.randint(4, 24))]
    size = rng.randint(1, 6)
    paging.append({"pages": pages, "frames": size,
                   "expected": {"FIFO": fifo(pages, size), "LRU": lru(pages, size), "OPT": opt(pages, size), "CLOCK": clock(pages, size)}})

sync = []
for chosen in combinations(range(6), 3):
    order = [1 if i in chosen else 2 for i in range(6)]
    sync.append({"order": order, "expected": increment_twice(order)})

locks = []
for number in range(900):
    count = rng.randint(2, 4)
    plans = [[i, (i + 1) % count] if rng.random() < 0.7 else [(i + 1) % count, i] for i in range(count)]
    rule = ("own", "same", "all", "back", "bank", "watch")[number % 6]
    locks.append({"rule": rule, "plans": plans, "expected": hold_and_wait(plans, rule, [rng.randint(1, count) for _ in range(rng.randint(6, 40))])})

films = []
for number in range(2000):
    net = [int(rng.random() < (0.9, 0.7, 0.5, 0.3)[number % 4]) for _ in range(rng.randint(1, 20))]
    if number % 100 == 0:
        net = [0] * len(net)
    total, slots, start = rng.randint(1, 12), rng.randint(1, 12), rng.randint(1, 20)
    films.append(["".join(map(str, net)), total, slots, start, film(net, total, slots, start)])


slow = []
for number in range(1500):
    net = [int(rng.random() < (1, 0.85, 0.6)[number % 3]) for _ in range(rng.randint(1, 20))]
    total, slots, start, each = rng.randint(1, 12), rng.randint(1, 12), rng.randint(1, 20), rng.randint(1, 5)
    slow.append(["".join(map(str, net)), total, slots, start, each, slow_film(net, total, slots, start, each)])


def first_better(size, kinds):
    tried, length = 0, 0
    while True:
        length += 1
        for tail in product(range(1, kinds + 1), repeat=length):
            fresh = [max(tail[:i], default=0) + 1 for i in range(length)]
            if any(page > limit for page, limit in zip(tail, fresh)) or any(a == b for a, b in zip(tail, tail[1:])):
                continue
            tried += 1
            if sum(not step[0] for step in fifo(tail, size)) < sum(not step[0] for step in lru(tail, size)):
                return {"length": length, "tried": tried}


with open(__file__.replace("make_fixtures.py", "fixtures.json"), "w", encoding="utf-8") as file:
    json.dump({"schedules": schedules, "paging": paging, "sync": sync, "locks": locks, "films": films, "slow": slow, "shortest": first_better(3, 4)}, file, separators=(",", ":"))
print(len(schedules), len(paging) * 4, len(sync), len(locks), len(films), len(slow))
