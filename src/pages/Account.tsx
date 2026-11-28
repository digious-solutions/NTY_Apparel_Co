// pages/Account.tsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import Header from "@/components/Header";
import { toast } from "sonner";
import { MyRewards } from "@/components/account/MyRewards";
import { MyOrders } from "@/components/account/MyOrders";
import { MyCodes } from "@/components/account/MyCodes";
import { MyAffiliate } from "@/components/account/MyAffiliate";
import { MyBenchClub } from "@/components/account/MyBenchClub";
import MySubmitLift from "@/components/account/MySubmitLift";
import { MyShop } from "@/components/account/MyShop";
import { ArrowRight, Copy, Dumbbell, Gift, Home, LogOut, MapPin, Package, Ticket, Upload, User, Users, UserRound } from "lucide-react";
import { useSearchParams } from "react-router-dom";

type Section = "dashboard" | "rewards" | "orders" | "codes" | "benchclub" | "submitalift" | "affiliate" | "details" | "addresses" | "shop";

const NAV: { key: Section; label: string; icon: typeof Gift }[] = [
  { key: "dashboard", label: "Dashboard", icon: Home },
  // { key: "rewards", label: "Rewards", icon: Gift },
  // { key: "orders", label: "Orders", icon: Package },
  // { key: "codes", label: "Codes", icon: Ticket },
  { key: "shop", label: "Shop My Gear", icon: Package },
  { key: "benchclub", label: "Natty Verified", icon: Dumbbell },
  { key: "submitalift", label: "Submit a lift", icon: Upload },
  // { key: "shop", label: "Shop", icon: Package },
  { key: "affiliate", label: "Affiliate Dashboard", icon: Users },
  { key: "details", label: "Account Details", icon: User },
  { key: "addresses", label: "Addresses", icon: MapPin },
];

const API_URL = import.meta.env.VITE_API_URL || "https://slategrey-cattle-753687.hostingersite.com";

const Account = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading, signOut, updateUser } = useAuth();
  const [section, setSection] = useState<Section>("dashboard");
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    const tab = searchParams.get("tab") as Section;
    if (tab && NAV.some(item => item.key === tab)) {
      setSection(tab);
    } else {
      setSection("dashboard");
    }
  }, [searchParams]);

  useEffect(() => {
    // ✅ If not logged in, redirect to auth
    if (!loading && !user) {
      navigate("/auth", { replace: true });
      return;
    }

    // ✅ If user is admin, redirect to admin panel
    if (user?.role === "admin") {
      navigate("/admin", { replace: true });
      return;
    }

    // ✅ Set display name - Full name show karein
    if (user?.name) {
      setDisplayName(user.name);
    }
  }, [user, loading, navigate]);

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success("Signed out");
      navigate("/auth", { replace: true });
    } catch (error) {
      toast.error("Couldn't sign out");
      console.error("Sign out error:", error);
    }
  };

  // ✅ Update display name when user changes
  const handleNameUpdate = (newName: string) => {
    setDisplayName(newName);
    // ✅ Update user in context
    if (user) {
      updateUser({ ...user, name: newName });
    }
  };

  // ✅ Show loading while checking auth
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-foreground"></div>
      </div>
    );
  }

  // ✅ If no user, show nothing (redirect will happen)
  if (!user) {
    return null;
  }

  // ✅ Full name show karein - No split
  const fullName = displayName || "Member";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header account />
      {/* Scoped light theme for the account dashboard */}
      <div
        className="account-scope"
        style={
          {
            "--background": "0 0% 98%",
            "--foreground": "0 0% 8%",
            "--card": "0 0% 100%",
            "--card-foreground": "0 0% 8%",
            "--muted": "0 0% 96%",
            "--muted-foreground": "0 0% 45%",
            "--border": "0 0% 88%",
            "--input": "0 0% 88%",
            "--primary": "0 0% 8%",
            "--primary-foreground": "0 0% 100%",
            backgroundColor: "hsl(0 0% 97%)",
            color: "hsl(0 0% 8%)",
          } as React.CSSProperties
        }
      >
        <main className="account-scope min-h-[calc(100vh-60px)]">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 pt-8 pb-10 lg:py-14">
            <header className="mb-5 lg:mb-10">
              <h1 className="text-4xl sm:text-5xl tracking-tight leading-none" style={{ fontFamily: "'Arial Black', sans-serif" }}>
                My Account
              </h1>
              <p className="text-sm text-muted-foreground mt-2">Welcome back, {fullName}</p>
            </header>

            {section === "dashboard" ? (
              <DashboardHome
                onSelect={(nextSection) => {
                  setSection(nextSection);
                  navigate(nextSection === "dashboard" ? "/account" : `/account?tab=${nextSection}`, { replace: true });
                }}
                onNavigate={(path) => navigate(path)}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_1fr] lg:gap-8">
                <aside className="min-w-0">
                  <nav aria-label="Account sections" className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain touch-pan-x border-b border-foreground/10 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-24 lg:block lg:overflow-visible lg:border lg:border-foreground/10 lg:bg-card lg:pb-0">
                    {NAV.map((item) => {
                      const Icon = item.icon;
                      const active = section === item.key;
                      return (
                        <button
                          key={item.key}
                          onClick={() => {
                            setSection(item.key);
                            navigate(item.key === "dashboard" ? "/account" : `/account?tab=${item.key}`, { replace: true });
                          }}
                          className={`flex w-fit shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full border border-foreground/10 bg-card px-4 py-2.5 text-left text-sm tracking-wide transition ${active ? "bg-foreground text-background" : "hover:bg-foreground/5"} lg:w-full lg:shrink lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:border-b lg:border-foreground/10 lg:px-5 lg:py-4 lg:last:border-b-0`}
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.5} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                    <button
                      onClick={handleSignOut}
                      className="flex w-fit shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full border border-foreground/10 bg-card px-4 py-2.5 text-left text-sm tracking-wide text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground lg:w-full lg:shrink lg:gap-3 lg:rounded-none lg:border-x-0 lg:border-t lg:px-5 lg:py-4"
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.5} />
                      <span>Sign Out</span>
                    </button>
                  </nav>
                </aside>

                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl tracking-tight" style={{ fontFamily: "'Arial Black', sans-serif" }}>
                      {NAV.find((n) => n.key === section)?.label}
                    </h2>
                  </div>

                  {section === "rewards" && <MyRewards userId={String(user.id)} displayName={displayName} />}
                  {section === "orders" && <MyOrders email={user.email} />}
                  {section === "codes" && <MyCodes email={user.email} />}
                  {section === "benchclub" && <MyBenchClub />}
                  {section === "submitalift" && <MySubmitLift />}
                  {section === "shop" && <MyShop />}
                  {section === "affiliate" && <MyAffiliate email={user.email} />}
                  {section === "details" && (
                    <AccountDetails
                      userId={user.id}
                      email={user.email}
                      displayName={displayName}
                      onSaved={handleNameUpdate}
                    />
                  )}
                  {section === "addresses" && <AddressesPlaceholder />}
                </div>
              </div>
            )}
          </div>
        </main>
      </div >
    </div >
  );
};

function DashboardHome({
  onSelect,
  onNavigate,
}: {
  onSelect: (section: Section) => void;
  onNavigate: (path: string) => void;
}) {
  const copyOfferCode = async () => {
    try {
      await navigator.clipboard.writeText("EARNED15");
      toast.success("Offer code copied");
    } catch (error) {
      console.error("Failed to copy offer code:", error);
      toast.error("Couldn't copy the offer code");
    }
  };

  const tiles = [
    { title: "Shop My Gear", detail: "Browse member gear", icon: Package, section: "shop" as const, featured: true },
    { title: "Natty Verified", detail: "Your verification", icon: Dumbbell, section: "benchclub" as const },
    { title: "NRD (Depart.)", detail: "Recruitment progress", icon: UserRound, path: "#", progress: true, },
    { title: "Submit a Lift", detail: "Share your lift", icon: Upload, section: "submitalift" as const },
    { title: "Affiliate Dashboard", detail: "Your partner stats", icon: Users, section: "affiliate" as const },
    { title: "Account", detail: "Profile & settings", icon: User, section: "details" as const },
  ];

  return (
    <div className="max-w-4xl">
      <section className="rounded-2xl bg-[#171717] px-5 py-5 text-white shadow-[0_12px_24px_rgba(0,0,0,0.2)] sm:px-6 sm:py-6">
        <span className="inline-flex rounded-md bg-[#d0a45f] px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-black rounded-xl">
          NEW MEMBER OFFER
        </span>
        <h2 className="mt-4 text-[32px] leading-[1.05] tracking-tight sm:text-4xl" style={{ fontFamily: "'Arial Black', sans-serif" }}>
          YOU EARNED
          <br />
          <span className="text-[#d0a45f]">$15 OFF.</span>
        </h2>
        <p className="mt-3 text-sm leading-5 text-white/80">
          Use code EARNED15 at checkout for $15 off your Natty Verified gear.
        </p>
        <button
          type="button"
          onClick={() => void copyOfferCode()}
          className="mt-4 flex w-full items-center justify-between rounded-xl border border-dashed border-[#d0a45f] px-3.5 py-3 text-left text-sm font-semibold tracking-wide hover:bg-white/5"
          aria-label="Copy offer code EARNED15"
        >
          <span>EARNED15</span>
          <span className="flex items-center gap-2 text-xs font-normal">
            <Copy className="h-4 w-4" />
            Copy
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelect("shop")}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#d0a45f] px-4 py-4 text-sm font-bold tracking-wide text-black transition-colors hover:bg-[#ddb875]"
        >
          AVAIL OFFER <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4">
          {tiles.map(({ title, detail, icon: Icon, section, path, featured, progress }) => (
            <button
              key={title}
              type="button"
              onClick={() => path ? onNavigate(path) : section && onSelect(section)}
              className={`flex min-h-24 flex-col items-center justify-center rounded-2xl bg-white text-center shadow-[0_2px_10px_rgba(0,0,0,0.08)] transition-transform hover:-translate-y-0.5 sm:min-h-28 overflow-hidden ${featured ? "overflow-hidden !p-0" : ""}`}
              aria-label={title}
            >
              {featured ? (
                <>
                  <span className="flex w-full items-center justify-center gap-2 border-b border-black/5 px-3 py-3 text-sm font-semibold">
                    <Icon className="h-4 w-4" />
                    {title}
                  </span>
                  <span className="flex w-full flex-1 flex-col items-start justify-center bg-[#171717] px-4 py-3 text-left text-white">
                    <span className="text-[8px] tracking-[0.2em] text-white/75">NATTY VERIFIED</span>
                    <span className="mt-1 flex w-full items-center justify-between text-[11px] font-semibold text-[#d0a45f]">
                      CLUB COLLECTION <ArrowRight className="h-4 w-4" />
                    </span>
                    <span className="mt-1 text-[8px] text-white/65">Browse your gear</span>
                  </span>
                </>
              ) : progress ? (
                <>
                  <span className="flex w-full items-center justify-center gap-2 border-b border-black/5 px-3 py-3 text-xs font-semibold">
                    <Icon className="h-4 w-4" />
                    {title}
                  </span>
                  <span className="flex w-full flex-1 flex-col justify-center bg-[#171717] px-4 py-3 text-left text-white">
                    <span className="flex items-center justify-between text-[10px] uppercase">
                      Recruitment progress
                      <span className="text-[#d0a45f]">0/15 Recruits</span>
                    </span>
                    <span className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#39464e]">
                      <span className="block h-full w-3/5 rounded-full bg-[#39464e]" />
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <Icon className="mb-2 h-5 w-5" strokeWidth={1.8} />
                  <span className="text-xs font-semibold sm:text-sm">{title}</span>
                  <span className="mt-1 text-[9px] text-muted-foreground">{detail}</span>
                </>
              )}
            </button>
          ))}
      </div>
    </div>
  );
}

function AccountDetails({
  userId,
  email,
  displayName,
  onSaved,
}: {
  userId: number;
  email: string;
  displayName: string;
  onSaved: (n: string) => void;
}) {
  const [name, setName] = useState(displayName);
  const [saving, setSaving] = useState(false);

  // ✅ Update local state when displayName prop changes
  useEffect(() => {
    setName(displayName);
  }, [displayName]);

  const save = async () => {
    if (!name.trim() || name.trim() === displayName) {
      toast.info("No changes to save");
      return;
    }

    setSaving(true);
    try {
      const token = localStorage.getItem("auth_token");
      const response = await fetch(`${API_URL}/api/bench-club/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: name.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Couldn't save");
      }

      toast.success("Saved successfully");

      // ✅ Update local state
      setName(name.trim());
      // ✅ Call parent callback to update context and localStorage
      onSaved(name.trim());

    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="border border-foreground/10 bg-card p-6 space-y-5 max-w-xl">
      <div>
        <label className="text-[10px] tracking-[0.25em] uppercase text-muted-foreground">Email</label>
        <p className="text-sm mt-1.5">{email}</p>
      </div>
      <div>
        <label className="text-[10px] tracking-[0.25em] uppercase text-muted-foreground">Display Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1.5 w-full border border-foreground/15 bg-background px-3 py-2.5 text-sm focus:outline-none focus:border-foreground"
        />
      </div>
      <button
        onClick={save}
        disabled={saving || !name.trim() || name.trim() === displayName}
        className="bg-foreground text-background px-5 py-2.5 text-xs tracking-[0.2em] uppercase disabled:opacity-40"
      >
        {saving ? "Saving..." : "Save Changes"}
      </button>
    </section>
  );
}

function AddressesPlaceholder() {
  return (
    <section className="border border-foreground/10 bg-card p-12 text-center">
      <MapPin className="w-8 h-8 mx-auto mb-4 text-muted-foreground/50" strokeWidth={1.5} />
      <p className="text-sm tracking-wider uppercase text-muted-foreground">Addresses are saved at checkout</p>
      <p className="text-xs text-muted-foreground mt-2">Your most recent shipping address is reused automatically.</p>
    </section>
  );
}

export default Account;