import type { Account } from "./accounts";
import { StackActions, useNavigation, type NavigatorScreenParams } from "@react-navigation/native";

export type TabParams = {
  Overview: undefined;
  OpenJobs: undefined;
  Jobs: undefined;
  Crew: undefined;
  Request: undefined;
  Bids: undefined;
  Profile: undefined;
  Users: undefined;
  Businesses: undefined;
  Payments: undefined;
  More: undefined;
};
export type Params = {
  /** customer: a kind of work was tapped on the first screen */
  SignIn: { customer?: string } | undefined;
  Welcome: undefined;
  Assistant: undefined;
  /** google: signed in at Google, but no FieldFlow account yet */
  Register: { as?: Account; google?: string } | undefined;
  Join: undefined;
  Server: undefined;
  Account: undefined;
  Home: NavigatorScreenParams<TabParams> | undefined;
  Job: { id: number; photosFailed?: boolean };
  OpenJob: { id: number };
  NewJob: undefined;
  Notifications: undefined;
  Technician: { id: number };
  Team: undefined;
  /** mine: only the jobs an owner does themselves */
  AllJobs: { mine?: boolean } | undefined;
  MyProfile: undefined;
  Plan: undefined;
  PaymentList: undefined;
  Services: undefined;
  PaymentResult: { id: number; url?: string };
};
type Args<K extends keyof Params> = undefined extends Params[K] ? [params?: Params[K]] : [params: Params[K]];

/** Opens a screen on top of this one, from a tab as well as from another screen. */
export function useGo() {
  const nav = useNavigation();
  return {
    to: <K extends keyof Params>(name: K, ...[params]: Args<K>) => nav.dispatch(StackActions.push(name, params)),
    /** Opens a screen in place of this one, so "back" doesn't return here. */
    replace: <K extends keyof Params>(name: K, ...[params]: Args<K>) => nav.dispatch(StackActions.replace(name, params)),
    home: () => nav.dispatch(StackActions.popToTop()),
    canBack: () => nav.canGoBack(),
    back: () => { if (nav.canGoBack()) nav.goBack(); },
  };
}
