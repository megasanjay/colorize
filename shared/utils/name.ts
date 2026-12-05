import {
  asteriskCensorStrategy,
  englishDataset,
  englishRecommendedTransformers,
  RegExpMatcher,
  TextCensor,
} from "obscenity";

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

const censor = new TextCensor().setStrategy(asteriskCensorStrategy());

/** Single letters split by dots, dashes, spaces etc., like "F.U.C.K" or "s h i t". */
const SPACED_LETTERS = /^[a-z0-9@$!]([\s._*-]+[a-z0-9@$!])+$/i;

/** True if a player name contains swear words or slurs. */
export const isOffensiveName = (name: string) =>
  matcher.hasMatch(name) ||
  (SPACED_LETTERS.test(name) &&
    matcher.hasMatch(name.replace(/[\s._*-]+/g, "")));

/** Replace offensive parts of a name with asterisks, e.g. for names saved before filtering. */
export const censorName = (name: string) =>
  censor.applyTo(name, matcher.getAllMatches(name));

export const OFFENSIVE_NAME_MESSAGE = "Please choose a different name";
