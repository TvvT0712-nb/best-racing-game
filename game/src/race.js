// Race state: laps, positions, timing and wrong-way detection. A lap
// only counts when the car crossed the line after passing the halfway
// checkpoint, so cutting the start straight backwards cannot farm laps.
export function makeRace(track, laps = 3) {
  return {
    track,
    laps,
    time: 0,
    phase: 'title', // title | countdown | racing | finished
    countdown: 0,
    lapLabel(lap) {
      const shown = Math.min(lap + 1, laps);
      return `LAP ${shown}/${laps}`;
    },
  };
}

// Feed a car's fresh centreline progress s (already wrapped to the loop)
// after it moved; updates lap, total progress, lap times and wrong-way.
export function updateRaceProgress(race, car, s, now = race.time) {
  const L = race.track.length;
  const prevS = car.s;
  car.s = s;
  if (s > car.maxS) car.maxS = s;

  // Wrapped past the line forward.
  if (prevS > L * 0.75 && s < L * 0.25) {
    if (!car.armed) {
      // First crossing is the race start, not a lap: arm counting now.
      car.armed = true;
      car.maxS = 0;
    } else if (car.maxS > L * 0.5) {
      car.lap += 1;
      car.maxS = 0;
      const lapTime = now - car.lapStart;
      car.lastLapTime = lapTime;
      if (car.bestLapTime === null || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
      car.lapStart = now;
      if (car.lap >= race.laps && !car.finished) {
        car.finished = true;
        car.finishTime = now;
      }
    }
  }
  // Wrapped backwards across the line: undo nothing, just ignore.
  if (prevS < L * 0.25 && s > L * 0.75 && car.maxS < L * 0.5) {
    // Driving the wrong way over the line; maxS stays put.
  }

  car.total = car.lap * L + car.s;
  // Wrong way: clearly losing ground against the furthest point reached.
  car.wrongWay = car.maxS - car.s > 60 && car.maxS > 60;
}

// Positions: finished cars first (by finish time), then by total progress.
export function racePositions(race, cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
}

export function positionOf(race, cars, car) {
  return racePositions(race, cars).indexOf(car) + 1;
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}
