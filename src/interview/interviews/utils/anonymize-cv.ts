export interface CandidateCV {
  name: string;
  skills: string[];
  email?: string;
  phone?: string;
  address?: string;
  birthdate?: string;
  linkedin?: string;
  [k: string]: unknown;
}

export function anonymizeCandidate(
  cv: CandidateCV,
  anonymize: boolean,
): CandidateCV {
  if (!anonymize) return cv;
  const { email, phone, address, birthdate, linkedin, ...rest } = cv;
  return { ...rest };
}
