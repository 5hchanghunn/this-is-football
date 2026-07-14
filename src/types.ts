export interface PlayerStats {
  pace: number;
  shooting: number;
  passing: number;
  stamina: number;
  defense: number;
}

export interface Player {
  id: string;
  name: string;
  position: string;
  number: number;
  stats: PlayerStats;
  condition: number;
}

export interface TeamPhoto {
  url: string;
  caption: string;
  focus?: string;
}

export interface TeamTrivia {
  flag: string;
  food: string[];
  attractions: string[];
  tmi: string;
  photos: TeamPhoto[];
}

export interface Team {
  id: string;
  name: string;
  formation: string;
  players: Player[];
  trivia: TeamTrivia;
}

export interface ManagerEffects {
  tacticChangeCooldownMultiplier?: number;
  fanSupportDecayPerMatch?: number;
  mediaRelationDecayPerMatch?: number;
  squadMoraleBonus?: number;
  preferredFormationBonus?: number;
  otherFormationPenalty?: number;
  lineupVariance?: number;
  scoutingUnlocked?: boolean;
}

export type InterviewStyle = "limited" | "standard" | "friendly";

export interface Manager {
  id: string;
  name: string;
  description: string;
  effects: ManagerEffects;
  interviewStyle: InterviewStyle;
}

export type AnswerTone = "defensive" | "honest" | "provocative" | "humorous";

export interface PressAnswer {
  text: string;
  fanSupport: number;
  mediaRelation: number;
  squadMorale: number;
}

export interface PressQuestion {
  id: string;
  question: string;
  answers: Partial<Record<AnswerTone, PressAnswer>>;
}

export type MatchOutcome = "win" | "draw" | "loss";

export interface GameData {
  teams: Team[];
  managers: Manager[];
  interviewStyleOptions: Record<InterviewStyle, AnswerTone[]>;
  pressQuestions: Record<MatchOutcome, PressQuestion[]>;
}
