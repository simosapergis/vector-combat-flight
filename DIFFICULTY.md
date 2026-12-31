# Vector Combat Flight difficulty notes

The current game has one ruleset for casual browser and mobile players.
Hard, Very Hard and Extreme are planned difficulty names.
Their exact settings are still open.

## Gun aiming

**Keep the current aim assist for now.**
When a target is locked within 1,800 m, the game points each round at the target as it leaves the gun.
The round then flies straight.
This explains why a player can hit a target without lining up the crosshair precisely.
Missiles can track a locked target in flight from under 3,400 m.

**Require more precise aiming at higher difficulties.**
Keep the gun's reach separate from how much help the player gets with aiming.
One option is to narrow the gun assist area progressively and test fully manual gun aim on Extreme.
If gun and missile assistance differ, show when a target is in range and when gun aim assist is active.

## Target placement

**Default placement is implemented.**
Each flight picks one site at random in each of 18 sectors, nine along each shore.
The [coordinate pool](target-sites.js) contains six options per sector, with at least 600 m between simultaneously active targets.
Each aim point sits 8 m above the highest sampled point under the target.

The [placement tests](target-sites.test.mjs) check every site from nine approaches over the channel at 200 m altitude.
Each shot must start within gun range and clear the terrain by at least 5 m at the sampled points.
These checks cover the intended approaches, so other angles can still be obstructed.

Save challenging positions for Hard, Very Hard and Extreme.
Before adding a difficult position, verify that a player can see and hit the target from at least one approach.

## Possible progression

The default row describes the current game.
The other settings are proposals for playtesting.

| Difficulty | Gun aiming | Target placement |
| --- | --- | --- |
| Current default | Keep existing assist | Favor exposed locations with several clear approaches |
| Hard | Require closer alignment | Mix in some positions screened by ridges |
| Very Hard | Assist only near the crosshair | Use more positions that require choosing an approach |
| Extreme | Try fully manual gun aim | Include the most demanding verified positions |

## Other difficulty considerations

- **Landing.** The default game now offers directional cues and optional landing assist from either end of the carrier.
  Manual touchdown allows 110 m/s speed, 14 m/s descent and 23 m of lateral error, subject to deck alignment and tower clearance.
  The same touchdown checks apply to both methods.
  Landing without using assist earns 150 points.
  Using assist at any time in the flight sets the landing reward to 50 points.
  No landing rules have been assigned to higher difficulties.
- **Resources.** The current starting load is 600 rounds, 24 missiles and 100% fuel.
  The return warning leaves the pilot in control.
  No difficulty-specific changes to these limits or [scoring and medals](README.md#medals) have been agreed.
- **Playtesting.** Try the same targets with touch and keyboard controls before combining reduced aim assist with harder terrain.
  Compare rounds spent per gun kill and how often players can spot a clear approach.
