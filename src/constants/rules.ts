import { Rulebook } from '../types';

export const OFFICIAL_RULEBOOKS: Rulebook[] = [
  {
    id: 'icf-laws-2024',
    code: 'ICF-2024-V3',
    title: 'ICF International Laws of Carrom (8th Edition)',
    version: '8.2.1',
    organization: 'ICF',
    classification: 'official_sanctioned',
    isOfficial: true,
    effectiveYear: 2024,
    summary: 'The officially recognized International Carrom Federation (ICF) rulebook governing world championships, national championships, and sanctioned international events.',
    updatedAt: '2024-01-15T00:00:00Z',
    sections: [
      {
        id: 'sec-1',
        number: 'Section I',
        heading: 'Standard Equipment & Board Specifications',
        laws: [
          {
            number: 'Law 1',
            title: 'Playing Surface',
            text: 'The playing surface of the Carrom Board shall be of wood (plywood) and of a minimum of 8 mm thickness, smooth and flat, measuring not less than 73.50 cm and not more than 74.00 cm square with a wooden frame bounding the playing surface.',
            penalty: 'Boards failing tolerance will be disqualified from sanctioned matches.'
          },
          {
            number: 'Law 2',
            title: 'Frame & Corner Pockets',
            text: 'The frame shall be made of rosewood or any other hard wood with a quick and proper rebound. The four corner pockets shall have an inward diameter of 4.45 cm (tolerance 0.15 cm) with circular cut-outs.',
          },
          {
            number: 'Law 3',
            title: 'Carrommen & Striker Specifications',
            text: 'The carrommen shall be of wood in circular shape with flat surface: 9 White, 9 Black, and 1 Red (Queen). Diameter shall be 3.18 cm max and thickness 0.70 to 0.90 cm. Weight shall not exceed 5.50 grams each. Striker shall be smooth, circular, with maximum diameter 4.13 cm and weight not exceeding 15.00 grams.',
            penalty: 'Use of illegal striker leads to immediate forfeiture of the board.'
          }
        ]
      },
      {
        id: 'sec-2',
        number: 'Section II',
        heading: 'Player Positioning & Sitting Posture',
        laws: [
          {
            number: 'Law 4',
            title: 'Seating Boundaries',
            text: 'In singles, players shall sit opposite each other. In doubles, partners shall sit opposite each other. A player shall sit fully on the chair or stool. At no point during a stroke may the player shift the chair or lift both hips off the seat.',
            penalty: 'Foul. A due carromman is placed in the center circle if penalty applies.'
          },
          {
            number: 'Law 5',
            title: 'Hand & Elbow Placement',
            text: 'The hand of the player may touch the playing surface inside the quadrant boundary lines, but the elbow or arm must not cross the imaginary extension of the frame arrow lines.',
            penalty: 'Technical foul. Turn passes immediately.'
          }
        ]
      },
      {
        id: 'sec-3',
        number: 'Section III',
        heading: 'Striking Regulations & Thumb Technique',
        laws: [
          {
            number: 'Law 6',
            title: 'Placement on Baseline',
            text: 'The striker must touch both the front line and the rear baseline of the player’s side, or completely cover one of the base circle endpoints without overlapping its perimeter boundary in an unallowable manner.',
            penalty: 'Warning on first offense; foul and due on repeated violation.'
          },
          {
            number: 'Law 7',
            title: 'Striking Motion (Forward Push & Flick)',
            text: 'The striker shall be flicked by one finger or thumb of either hand. Pushing the striker with a drag motion or using two hands simultaneously is strictly prohibited. Backward striking is only permitted if the finger clears the base circle without contacting other carrommen improperly.',
            penalty: 'Foul called by referee; turn lost and 1 due carromman incurred.'
          }
        ]
      },
      {
        id: 'sec-4',
        number: 'Section IV',
        heading: 'The Queen and Cover Regulations',
        laws: [
          {
            number: 'Law 8',
            title: 'Right to Pocket the Queen',
            text: 'A player has the right to pocket the Queen and endeavor to cover her from the first turn. However, the Queen cannot be covered unless the player pockets at least one carromman of their own color in the same or immediately following stroke.',
            penalty: 'If cover is missed, the Queen is replaced in the Center Circle.'
          },
          {
            number: 'Law 9',
            title: 'Valid Cover Stroke',
            text: 'If the Queen is pocketed, the player must pocket another carromman of their designated color in the same stroke or in the very next stroke. If successful, the Queen is covered. If the covering piece is not pocketed, the Queen is returned to the center circle by the umpire before the opponent strikes.',
          },
          {
            number: 'Law 10',
            title: 'Simultaneous Pocketing of Queen and Cover',
            text: 'If the Queen and one carromman of the player’s own color are pocketed in the same stroke, the Queen is automatically covered without requiring an additional stroke.',
          }
        ]
      },
      {
        id: 'sec-5',
        number: 'Section V',
        heading: 'Fouls, Penalties, and Dues',
        laws: [
          {
            number: 'Law 11',
            title: 'Pocketing the Striker',
            text: 'If a player pockets only the striker, a foul is committed. A penalty of one carromman of the player’s color is owed (Due). The opponent earns the turn. The due carromman shall be placed in the Center Circle by the umpire.',
            penalty: '1 Due carromman placed in center circle + turn ends.'
          },
          {
            number: 'Law 12',
            title: 'Striker with Own Carromman Pocketed',
            text: 'If the striker and one carromman of the player’s own color are pocketed in the same stroke, two carrommen shall be taken out (one for the pocketed piece returned plus one penalty due), but the player retains their turn.',
          },
          {
            number: 'Law 13',
            title: 'Pocketing Opponent’s Carromman',
            text: 'If a player pockets an opponent’s carromman, the pocketed piece remains down and counts for the opponent. The player retains the turn only if their own piece was pocketed in the same stroke.',
          },
          {
            number: 'Law 14',
            title: 'Overdue Penalties',
            text: 'If a player owes a due but has no pocketed carrommen available on the board to pay, the due remains recorded as "Outstanding Due" and must be placed in the center immediately when that player pockets their next carromman.',
          }
        ]
      },
      {
        id: 'sec-6',
        number: 'Section VI',
        heading: 'Board Completion, Scoring, and Slams',
        laws: [
          {
            number: 'Law 15',
            title: 'Board Win & Points Calculation',
            text: 'A board is won when a player pockets all of their designated carrommen. The winner scores 1 point for each of the opponent’s carrommen remaining on the board. In addition, if the winner had successfully pocketed and covered the Queen, an extra 3 points are awarded, provided the winner has not reached 21 or 24 points (under standard 25/29 match rules).',
          },
          {
            number: 'Law 16',
            title: 'White Slam and Black Slam Recognition',
            text: 'White Slam: When the player breaking with White pockets all 9 white carrommen plus Queen in their opening break without relinquishing turn. Black Slam: When Black clears all 9 black pieces and Queen on their very first turn following White’s break.',
          },
          {
            number: 'Law 17',
            title: 'Match Target Points',
            text: 'Standard ICF matches are played as best of 3 boards or race to 25 points, with a maximum time limit of 25 minutes per board in timed tournament play.',
          }
        ]
      },
      {
        id: 'sec-7',
        number: 'Section VII',
        heading: 'Referee Authority & Dispute Resolution',
        laws: [
          {
            number: 'Law 18',
            title: 'Umpire Sole Judge of Fact',
            text: 'The umpire appointed by the tournament committee is the sole judge of fact regarding striker placement, fouls, dues, and Queen validity. Their decision on playing incidents is final on the board.',
          },
          {
            number: 'Law 19',
            title: 'Chief Referee Appeal Protocol',
            text: 'Appeals on interpretation of laws must be submitted to the Chief Referee immediately prior to the next stroke being executed. Once the next stroke is played, prior board incidents cannot be revised.',
          }
        ]
      }
    ]
  },
  {
    id: 'aicf-national-regulations',
    code: 'AICF-REG-2024',
    title: 'All India Carrom Federation (AICF) National Tournament Regulations',
    version: '6.4.0',
    organization: 'AICF',
    classification: 'official_sanctioned',
    isOfficial: true,
    effectiveYear: 2024,
    summary: 'Rules and administrative guidelines enforced across Indian National, Zonal, State, and District Carrom Championships recognized by AICF.',
    updatedAt: '2024-03-20T00:00:00Z',
    sections: [
      {
        id: 'aicf-sec-1',
        number: 'Regulation 1',
        heading: 'Eligibility and District/State Affiliations',
        laws: [
          {
            number: 'Reg 1.1',
            title: 'Player State Registration',
            text: 'Only players holding active AICF / State Association registration cards are eligible for ranking points in National and State circuits.',
          },
          {
            number: 'Reg 1.2',
            title: 'Dress Code & Etiquette',
            text: 'Players must wear designated state/club polo shirts and athletic trousers. Slippers and sleeveless shirts are prohibited during televised and quarterfinal onwards matches.',
          }
        ]
      },
      {
        id: 'aicf-sec-2',
        number: 'Regulation 2',
        heading: 'Powder Regulations & Board Maintenance',
        laws: [
          {
            number: 'Reg 2.1',
            title: 'Approved Powder Quality',
            text: 'Only high-grade boric acid carrom powder or vegetable starch approved by AICF Technical Committee may be sprinkled. Players must not wipe powder onto pockets or frame surfaces.',
          }
        ]
      }
    ]
  },
  {
    id: 'recreational-ruleset',
    code: 'REC-CLUB-HOUSE',
    title: 'Club & Recreational Standard Rules',
    version: '1.2.0',
    organization: 'Recreational',
    classification: 'recreational',
    isOfficial: false,
    effectiveYear: 2023,
    summary: 'Simplified house rules for casual club tournaments and office leagues without penalty carryovers.',
    updatedAt: '2023-08-10T00:00:00Z',
    sections: [
      {
        id: 'rec-sec-1',
        number: 'House Rules',
        heading: 'Simplified Match Play',
        laws: [
          {
            number: 'House 1',
            title: 'Queen Value',
            text: 'Queen is worth 3 points. Cover is mandatory. Dues do not carry over across subsequent boards.',
          },
          {
            number: 'House 2',
            title: 'Direct Striking',
            text: 'Direct backwards striking from front baseline is permitted if striker does not cross center circle line.',
          }
        ]
      }
    ]
  }
];
