import type { Account } from "./api";
import type { operations } from "./api.generated";

type FeatureLink = {
  href: string;
  label: string;
  group: "public" | "account" | "seller" | "admin";
  operation: keyof operations;
  enabled: boolean;
  navigation?: true;
};

export const featureMenu: readonly FeatureLink[] = [
  { href: "/browse", label: "Browse", group: "public", operation: "browseListings", enabled: true },
  { href: "/lots/[id]", label: "Lot", group: "public", operation: "getAuction", enabled: false },
  { href: "/profiles/[id]", label: "Profile", group: "public", operation: "getProfile", enabled: false },
  { href: "/verify", label: "Verify", group: "public", operation: "getReceipt", enabled: false, navigation: true },
  { href: "/sign-in", label: "Sign in", group: "account", operation: "signIn", enabled: false },
  { href: "/join", label: "Register", group: "account", operation: "registerAccount", enabled: true },
  { href: "/confirm-email", label: "Confirm email", group: "account", operation: "confirmEmail", enabled: true },
  { href: "/reset", label: "Reset password", group: "account", operation: "requestPasswordReset", enabled: true },
  { href: "/reset/confirm", label: "Choose a new password", group: "account", operation: "resetPassword", enabled: true },
  { href: "/settings", label: "Settings", group: "account", operation: "updateSettings", enabled: true },
  { href: "/settings/delete", label: "Delete account", group: "account", operation: "deleteAccount", enabled: false },
  { href: "/watchlist", label: "Watchlist", group: "account", operation: "getWatchlist", enabled: true },
  { href: "/my-bids", label: "My bids", group: "account", operation: "getMyBids", enabled: false },
  { href: "/orders", label: "Orders", group: "account", operation: "getMyOrders", enabled: false },
  { href: "/orders/[id]", label: "Order", group: "account", operation: "getOrder", enabled: false },
  { href: "/sell", label: "Sell", group: "seller", operation: "createListing", enabled: true },
  { href: "/my-listings", label: "My listings", group: "seller", operation: "getMyListings", enabled: false },
  { href: "/my-listings/[id]/edit", label: "Edit listing", group: "seller", operation: "editListing", enabled: false },
  { href: "/my-listings/[id]/preview", label: "Preview listing", group: "seller", operation: "getMyListing", enabled: false },
  { href: "/my-listings/[id]/cancel", label: "Cancel listing", group: "seller", operation: "cancelListing", enabled: false },
  { href: "/admin", label: "Admin", group: "admin", operation: "getAdminActions", enabled: false },
  { href: "/admin/invite", label: "Send invitation", group: "admin", operation: "createInvite", enabled: true },
  { href: "/admin/invites", label: "Invitations", group: "admin", operation: "getInvites", enabled: false },
  { href: "/admin/listings", label: "Listings", group: "admin", operation: "getModerationListings", enabled: false },
  { href: "/admin/accounts", label: "Accounts", group: "admin", operation: "getModerationAccounts", enabled: false },
  { href: "/admin/ratings/[id]", label: "Rating review", group: "admin", operation: "getModerationRating", enabled: false },
  { href: "/admin/audit", label: "Admin log", group: "admin", operation: "getAdminActions", enabled: true },
];

export function isEligibleToSell(account?: Account): boolean {
  return account?.email_confirmed === true && !account.suspended;
}
