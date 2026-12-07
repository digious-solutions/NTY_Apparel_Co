// components/BenchClubForm.tsx
import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Upload, CheckCircle2, Lock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import NattyVerifiedAuthDialog from "@/components/NattyVerifiedAuthDialog";

interface BenchClubFormProps {
  onSuccess?: () => void;
}

type ExistingApplication = {
  name?: string;
  email?: string;
  instagram_handle?: string;
  phone_number?: string | null;
  lift_type: string;
  weight_tier: number;
  country?: string | null;
  age_group?: string | null;
  parent_guardian_email?: string | null;
  media_permission?: boolean | number | null;
  status: string;
};

const hasActiveApplication = (
  applications: ExistingApplication[],
  lift: string,
  weightTier: string,
) => applications.some((application) => {
  const status = application.status.toLowerCase();
  const applicationLift = application.lift_type.trim().toLowerCase();
  return (
    (status === "pending" || status === "approved") &&
    Number(application.weight_tier) === Number(weightTier) &&
    (applicationLift === lift.trim().toLowerCase() || applicationLift === "both")
  );
});

const API_URL = import.meta.env.VITE_API_URL || "https://slategrey-cattle-753687.hostingersite.com";

// ✅ ADDITION 1 — Country list (US first, rest alphabetical)
const COUNTRIES = [
  "United States",
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan",
  "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi",
  "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo (Congo-Brazzaville)", "Congo (DRC)", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czechia",
  "Denmark", "Djibouti", "Dominica", "Dominican Republic",
  "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia",
  "Fiji", "Finland", "France",
  "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana",
  "Haiti", "Honduras", "Hungary",
  "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy",
  "Jamaica", "Japan", "Jordan",
  "Kazakhstan", "Kenya", "Kiribati", "Kosovo", "Kuwait", "Kyrgyzstan",
  "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg",
  "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar",
  "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Korea", "North Macedonia", "Norway",
  "Oman",
  "Pakistan", "Palau", "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal",
  "Qatar",
  "Romania", "Russia", "Rwanda",
  "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Korea", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria",
  "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "Uruguay", "Uzbekistan",
  "Vanuatu", "Vatican City", "Venezuela", "Vietnam",
  "Yemen",
  "Zambia", "Zimbabwe",
];

const MySubmitLift = ({ onSuccess }: BenchClubFormProps) => {
  const { user, token, loading: authLoading } = useAuth();

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    socialHandle: "",
    phoneNumber: "",
    lift: "",
    weightTier: "",
    additionalNotes: "",
    videoFile: null as File | null,
    confirmVideo: false,
    // ✅ ADDITION — new fields
    country: "",
    ageGroup: "" as "" | "18+" | "13-17" | "under-13",
    parentGuardianEmail: "",
    mediaPermission: false,
    consentConfirmed: false,
  });
  const [loading, setLoading] = useState(false);
  const [existingApplications, setExistingApplications] = useState<ExistingApplication[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState(false);
  const [applicationsLoadError, setApplicationsLoadError] = useState("");
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [step, setStep] = useState<"idle" | "uploading" | "submitting" | "done">("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const liftOptions = ["Bench Press", "Deadlift"];
  const weightOptionsByLift: Record<string, string[]> = {
    "Bench Press": ["225", "315", "405", "500"],
    Deadlift: ["225", "315", "405", "500", "600", "700"],
  };
  const weightOptions = weightOptionsByLift[formData.lift] ?? [];

  // ✅ Auto-fill user data when logged in
  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        fullName: user.name || "",
        email: user.email || "",
      }));
    }
  }, [user]);

  useEffect(() => {
    if (!user || !token) {
      setExistingApplications([]);
      setApplicationsLoadError("");
      return;
    }

    let cancelled = false;
    const loadPreviousApplications = async () => {
      setApplicationsLoading(true);
      setApplicationsLoadError("");
      try {
        const response = await fetch(`${API_URL}/api/bench-club/my-applications`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.data)) {
          throw new Error(data.error || "Failed to load your previous applications.");
        }

        if (cancelled) return;
        const applications = data.data as ExistingApplication[];
        setExistingApplications(applications);

        const previousApplication = applications[0];
        if (previousApplication) {
          setFormData((previous) => ({
            ...previous,
            fullName: previousApplication.name || user.name || previous.fullName,
            email: previousApplication.email || user.email || previous.email,
            socialHandle: previousApplication.instagram_handle || previous.socialHandle,
            phoneNumber: previousApplication.phone_number || previous.phoneNumber,
            country: previousApplication.country || previous.country,
            ageGroup: previousApplication.age_group === "18+" || previousApplication.age_group === "13-17"
              ? previousApplication.age_group
              : previous.ageGroup,
            parentGuardianEmail: previousApplication.parent_guardian_email || previous.parentGuardianEmail,
            mediaPermission: Boolean(previousApplication.media_permission),
          }));
        }
      } catch (error) {
        console.error("Failed to load previous applications:", error);
        if (!cancelled) {
          setApplicationsLoadError("We couldn't load your previous application details. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setApplicationsLoading(false);
        }
      }
    };

    void loadPreviousApplications();
    return () => {
      cancelled = true;
    };
  }, [token, user]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
      ...(name === "lift" ? { weightTier: "" } : {}),
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (file) {
      if (!file.type.startsWith("video/")) {
        toast.error("Please upload a valid video file.");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        toast.error("Video file size must be less than 100MB.");
        return;
      }
      setFormData(prev => ({ ...prev, videoFile: file }));
      setUploadProgress(0);
      setStep("idle");
    }
  };

  // ✅ Upload Video with Progress Tracking
  const uploadVideo = async (file: File): Promise<string> => {
    const token = localStorage.getItem('auth_token');
    const videoFormData = new FormData();
    videoFormData.append("video", file);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          setUploadProgress(progress);
        }
      });

      xhr.addEventListener("load", () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response.data.video_url);
          } catch (error) {
            reject(new Error("Invalid response from server"));
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            reject(new Error(error.error || "Video upload failed"));
          } catch {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        }
      });

      xhr.addEventListener("error", () => {
        reject(new Error("Network error occurred"));
      });

      xhr.addEventListener("abort", () => {
        reject(new Error("Upload cancelled"));
      });

      xhr.open("POST", `${API_URL}/api/bench-club/upload-video`);
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.send(videoFormData);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (!user) {
      setAuthDialogOpen(true);
      return;
    }

    const { fullName: bodyFullName, email: bodyEmail, socialHandle, lift, weightTier, videoFile, confirmVideo } = formData;

    // ✅ Auto-populate fullName and email from the logged-in user's profile
    const fullName = (bodyFullName || user?.name || '').trim();
    const email = (bodyEmail || user?.email || '').trim().toLowerCase();

    if (!fullName || !email || !socialHandle.trim() || !lift || !weightTier || !videoFile || !confirmVideo) {
      toast.error("Please fill in all required fields and upload your video.");
      return;
    }

    // ✅ ADDITION — validate country + age
    if (!formData.country) {
      toast.error("Please select your country.");
      return;
    }
    if (!formData.ageGroup) {
      toast.error("Please confirm your age.");
      return;
    }
    if (formData.ageGroup === "under-13") {
      toast.error("You must be at least 13 to join Natty Verified.");
      return;
    }
    if (formData.ageGroup === "13-17" && !formData.parentGuardianEmail.trim()) {
      toast.error("Parent/guardian email is required for members under 18.");
      return;
    }
    if (!formData.consentConfirmed) {
      toast.error("Please confirm your application consent.");
      return;
    }

    if (applicationsLoading || applicationsLoadError) {
      toast.error(applicationsLoadError || "Please wait while we check your previous applications.");
      return;
    }

    if (hasActiveApplication(existingApplications, lift, weightTier)) {
      toast.error(`You already have a pending or approved ${lift} application for ${weightTier} lbs.`);
      return;
    }

    setLoading(true);
    setUploadProgress(0);
    setStep("uploading");

    try {
      const token = localStorage.getItem('auth_token');

      const applicationsResponse = await fetch(`${API_URL}/api/bench-club/my-applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const applicationsData = await applicationsResponse.json();
      if (!applicationsResponse.ok || !Array.isArray(applicationsData.data)) {
        throw new Error(applicationsData.error || "Couldn't check your previous applications.");
      }
      const latestApplications = applicationsData.data as ExistingApplication[];
      setExistingApplications(latestApplications);
      if (hasActiveApplication(latestApplications, lift, weightTier)) {
        setStep("idle");
        toast.error(`You already have a pending or approved ${lift} application for ${weightTier} lbs.`);
        return;
      }

      // 1. Upload video with progress
      let videoUrl: string;
      try {
        videoUrl = await uploadVideo(videoFile);
        setUploadProgress(100);
        toast.success("Video uploaded!");
      } catch (uploadError) {
        console.error("Video upload failed:", uploadError);
        toast.error(uploadError instanceof Error ? uploadError.message : "Failed to upload video.");
        setLoading(false);
        setStep("idle");
        setUploadProgress(0);
        return;
      }

      // 2. Submit application
      setStep("submitting");
      toast.info("Submitting application...");

      const response = await fetch(`${API_URL}/api/bench-club/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          user_id: user.id,
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          socialHandle: socialHandle.trim(),
          phoneNumber: formData.phoneNumber || null,
          lift,
          weightTier: parseInt(weightTier, 10),
          videoUrl,
          additionalNotes: formData.additionalNotes || null,
          // ✅ ADDITION — new fields sent to backend
          country: formData.country,
          ageGroup: formData.ageGroup,
          parentGuardianEmail: formData.ageGroup === "13-17" ? formData.parentGuardianEmail.trim().toLowerCase() : null,
          mediaPermission: formData.mediaPermission,
          footageApprovedForPromo: formData.ageGroup === "18+" && formData.mediaPermission,
          consentConfirmed: formData.consentConfirmed,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Submission failed.");
      }

      setStep("done");
      setSubmitted(true);
      toast.success("Application submitted successfully!");

      // 3. Send confirmation email (background)
      try {
        await fetch(`${API_URL}/api/email/bench-club-received`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            name: fullName.trim().split(" ")[0],
            tier: weightTier,
            liftType: formData.lift,
          }),
        });
      } catch (emailError) {
        console.error("Email send failed:", emailError);
      }

      onSuccess?.();

    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
      toast.error(message);
      setStep("idle");
    } finally {
      setLoading(false);
    }
  };

  // Keep the application page visible while login or account creation happens in the dialog.
  if (!authLoading && !user) {
    return (
      <>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="rounded-xl border border-gray-200 bg-white p-8 text-center shadow-lg md:p-10"
        >
          <div className="flex flex-col items-center justify-center py-8">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
              <Lock className="h-8 w-8 text-amber-600" />
            </div>
            <h3 className="mb-2 text-xl font-semibold text-gray-900">Login Required</h3>
            <p className="mb-6 max-w-md text-gray-600">
              Sign in or create an account to submit your Natty Verified application. You&apos;ll stay right here.
            </p>
            <button
              onClick={() => setAuthDialogOpen(true)}
              className="rounded-lg bg-[#B8860B] px-8 py-3 font-medium text-white transition-colors hover:bg-[#a0750a]"
            >
              Login or Create Account
            </button>
          </div>
        </motion.div>
        <NattyVerifiedAuthDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} />
      </>
    );
  }

  // ✅ Show loading state
  if (authLoading) {
    return (
      <div className="bg-white p-8 md:p-10 rounded-xl shadow-lg border border-gray-200 text-center">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#B8860B]"></div>
        </div>
      </div>
    );
  }

  // ✅ Show success message
  if (submitted) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white border border-gray-200 p-12 text-center rounded-xl shadow-lg"
      >
        <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-6" />
        <h3 className="font-heading text-3xl tracking-wider text-[#B8860B] mb-4">
          APPLICATION RECEIVED
        </h3>
        <p className="font-body text-base text-gray-600 max-w-md mx-auto">
          We'll review your video and get back to you within 48 hours.
        </p>
      </motion.div>
    );
  }

  // ✅ Get button text based on step
  const getButtonText = () => {
    if (!loading) return "Submit Application";

    switch (step) {
      case "uploading":
        return `Uploading... ${uploadProgress}%`;
      case "submitting":
        return "Submitting...";
      case "done":
        return "Complete!";
      default:
        return "Please wait...";
    }
  };

  const isUnder13 = formData.ageGroup === "under-13";
  const isTeen = formData.ageGroup === "13-17";
  const selectedTierAlreadyApplied = Boolean(
    formData.lift &&
    formData.weightTier &&
    hasActiveApplication(existingApplications, formData.lift, formData.weightTier)
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="bg-white p-5 md:p-10 rounded-xl shadow-lg border border-gray-100"
    >
      <div className="max-w-[38rem] mx-auto">
        {/* User Info Banner */}
        {/* <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-green-800">Logged in as</p>
            <p className="text-sm text-green-700">{user?.email}</p>
          </div>
        </div> */}

        {/* Headers Section */}
        {/* <div className="text-center mb-8">
          <p className="font-body text-[12px] md:text-[16px] tracking-[5px] uppercase text-[#B8860B] mb-[20px] font-semibold">
            OFFICIAL REGISTRATION
          </p>
          <h2 className="font-heading leading-[45px] text-[2.5rem] md:text-[4.5rem] md:leading-[4.5rem] tracking-wider text-black md:mb-2 ">
            NATTY VERIFIED
          </h2>
          <h3 className="font-heading mb-[20px] leading-[45px] text-[2.5rem] md:text-[4.5rem] md:leading-[4.5rem] tracking-wider text-[#B8860B] md:mb-4">
            CLUB REGISTRATION
          </h3>
          <p className="font-body text-[12px] md:text-sm text-gray-600 leading-relaxed">
            Submit only after your video has been verified through <span className="text-[#B8860B] font-semibold">@NTYGear</span>.
          </p>
          <p className="font-body text-[12px] md:text-sm text-gray-600 mt-2">
            All submissions are reviewed individually before approval
          </p>
        </div> */}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Full Name */}
            {/* <div>
              <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
                FULL NAME <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="fullName"
                placeholder="eg: Jane smith"
                value={formData.fullName}
                onChange={handleInputChange}
                className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 placeholder:text-gray-400 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg"
                required
                disabled={loading}
              />
            </div> */}

            {/* Email */}
            {/* <div>
              <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
                EMAIL <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                name="email"
                placeholder="jane@gmail.com"
                value={formData.email}
                onChange={handleInputChange}
                className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 placeholder:text-gray-400 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg"
                required
                disabled={loading}
              />
            </div> */}
          </div>

          {/* Instagram / TikTok Handle */}
          <div>
            <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
              INSTAGRAM / TIKTOK HANDLE <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="socialHandle"
              placeholder="@jame"
              value={formData.socialHandle}
              onChange={handleInputChange}
              className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 placeholder:text-gray-400 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg"
              required
              disabled={loading}
            />
          </div>

          {/* Phone Number */}
          {/* <div>
            <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
              PHONE NUMBER
            </label>
            <input
              type="tel"
              name="phoneNumber"
              placeholder="(555) 123-4567"
              value={formData.phoneNumber}
              onChange={handleInputChange}
              className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 placeholder:text-gray-400 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg"
              disabled={loading}
            />
            <p className="font-body text-xs text-gray-500 mt-1.5 leading-relaxed">
              Optional — highly recommended for exclusive text-only discounts, drops, and Natty Verified updates.
            </p>
          </div> */}

          {/* ✅ ADDITION 1 — Country */}
          {/* <div>
            <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
              COUNTRY <span className="text-red-500">*</span>
            </label>
            <select
              name="country"
              value={formData.country}
              onChange={handleInputChange}
              className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg appearance-none"
              required
              disabled={loading}
            >
              <option value="">Select a Country...</option>
              {COUNTRIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div> */}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Lift */}
            <div>
              <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
                LIFT <span className="text-red-500">*</span>
              </label>
              <select
                name="lift"
                value={formData.lift}
                onChange={handleInputChange}
                className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg appearance-none"
                required
                disabled={loading}
              >
                <option value="">Select an Option...</option>
                {liftOptions.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            {/* Weight Tier */}
            <div>
              <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
                WEIGHT TIER <span className="text-red-500">*</span>
              </label>
              <select
                name="weightTier"
                value={formData.weightTier}
                onChange={handleInputChange}
                className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg appearance-none"
                required
                disabled={loading || !formData.lift}
              >
                <option value="">Select an Option...</option>
                {weightOptions.map(opt => (
                  <option
                    key={opt}
                    value={opt}
                    disabled={hasActiveApplication(existingApplications, formData.lift, opt)}
                  >
                    {opt} lbs{hasActiveApplication(existingApplications, formData.lift, opt) ? " — Already applied" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {applicationsLoading && (
            <p className="font-body text-sm text-gray-500" role="status">
              Loading your previous application details...
            </p>
          )}
          {applicationsLoadError && (
            <p className="font-body text-sm text-red-600" role="alert">
              {applicationsLoadError}
            </p>
          )}
          {selectedTierAlreadyApplied && (
            <p className="font-body text-sm text-red-600" role="alert">
              You already have a pending or approved application for this lift and weight tier. Please choose another tier.
            </p>
          )}

          {/* ✅ ADDITION 3 — Age Verification */}
          {/* <div>
            <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
              AGE VERIFICATION <span className="text-red-500">*</span>
            </label>
            <div className="space-y-3">
              {[
                { value: "18+", label: "18 or older" },
                { value: "13-17", label: "13 – 17" },
                { value: "under-13", label: "Under 13" },
              ].map(opt => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-3 p-3.5 border rounded-lg cursor-pointer transition-all ${formData.ageGroup === opt.value
                      ? "border-[#B8860B] bg-[#B8860B]/5"
                      : "border-[#0003] bg-[#0000001a] hover:border-[#B8860B]/50"
                    } ${loading ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <input
                    type="radio"
                    name="ageGroup"
                    value={opt.value}
                    checked={formData.ageGroup === opt.value}
                    onChange={handleInputChange}
                    className="w-4 h-4 accent-[#B8860B] cursor-pointer shrink-0"
                    required
                    disabled={loading}
                  />
                  <span className="font-body text-sm text-gray-900">{opt.label}</span>
                </label>
              ))}
            </div>

            {isUnder13 && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-3 p-4 bg-amber-50 border border-amber-200 rounded-lg"
              >
                <p className="font-body text-sm text-amber-900 leading-relaxed">
                  Not quite old enough yet! 💪 We love seeing young lifters putting in the work,
                  but you must be at least 13 to join Natty Verified. Keep training, and we can't
                  wait to welcome you on your 13th birthday!
                </p>
              </motion.div>
            )}

            {isTeen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4"
              >
                <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
                  PARENT/GUARDIAN EMAIL ADDRESS <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  name="parentGuardianEmail"
                  placeholder="parent@example.com"
                  value={formData.parentGuardianEmail}
                  onChange={handleInputChange}
                  className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 placeholder:text-gray-400 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg"
                  required
                  disabled={loading}
                />
                <p className="font-body text-xs text-gray-600 mt-2 leading-relaxed">
                  Members under 18 need parent or guardian permission to be featured on our website
                  or social media. Please provide a parent or guardian's email address so we can
                  request authorization. They can still join the club without permission to be featured.
                </p>
              </motion.div>
            )}
          </div> */}

          {/* Video Upload */}
          <div>
            <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
              YOUR VERIFICATION VIDEO <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type="file"
                ref={fileInputRef}
                accept="video/*"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                required
                disabled={loading}
              />
              <div className={`w-full border border-[#0003] bg-[#0000001a] text-gray-900 font-body text-sm px-5 py-3.5 flex items-center justify-between rounded-lg ${loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-[#B8860B] transition-colors'
                }`}>
                <span className={formData.videoFile ? 'text-gray-900' : 'text-gray-400'}>
                  {formData.videoFile ? formData.videoFile.name : "Choose File"}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-gray-300 text-xs">|</span>
                  <span className="text-gray-400">No file chosen</span>
                  <Upload className={`w-4 h-4 text-[#B8860B]/60 ${loading ? 'animate-pulse' : ''}`} />
                </div>
              </div>
            </div>

            {/* ✅ Upload Progress Bar - 0% to 100% */}
            {loading && step === "uploading" && (
              <div className="mt-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-gray-700">
                    <Loader2 className="inline w-3 h-3 animate-spin mr-1" />
                    Uploading video...
                  </span>
                  <span className="text-xs font-medium text-[#B8860B]">
                    {uploadProgress}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="h-2.5 rounded-full transition-all duration-300 bg-[#B8860B]"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {loading && step === "submitting" && (
              <div className="mt-3">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Loader2 className="w-4 h-4 animate-spin text-[#B8860B]" />
                  <span>Submitting your application...</span>
                </div>
              </div>
            )}
          </div>

          {/* ✅ ADDITION 2 — Permission to Feature (Optional) */}
          <div className="flex items-start gap-3 pt-1">
            <input
              type="checkbox"
              name="mediaPermission"
              checked={formData.mediaPermission}
              onChange={handleInputChange}
              className="mt-1 w-4 h-4 accent-[#B8860B] cursor-pointer shrink-0"
              disabled={loading || isUnder13}
            />
            <label className="font-body text-sm text-gray-600 leading-relaxed">
              I give Natty Apparel permission to use my submitted lifting videos, photos, and name on its website, social media, and promotional content.
              <span className="block text-xs text-gray-400 mt-1">Optional — unchecked by default.</span>
            </label>
          </div>

          {/* Confirmation Checkbox */}
          <div className="flex items-start gap-3 pt-1">
            <input
              type="checkbox"
              name="confirmVideo"
              checked={formData.confirmVideo}
              onChange={handleInputChange}
              className="mt-1 w-4 h-4 accent-[#B8860B] cursor-pointer shrink-0"
              required
              disabled={loading}
            />
            <label className="font-body text-sm text-gray-600 leading-relaxed">
              I confirm that this video is unedited and meets all the verification standards. I understand that any false or misleading submissions will result in disqualification.
            </label>
          </div>

          <div className="flex items-start gap-3 pt-1">
            <input
              type="checkbox"
              name="consentConfirmed"
              checked={formData.consentConfirmed}
              onChange={handleInputChange}
              className="mt-1 w-4 h-4 accent-[#B8860B] cursor-pointer shrink-0"
              required
              disabled={loading}
            />
            <label className="font-body text-sm text-gray-600 leading-relaxed">
              I confirm that the information in this application is accurate and consent to NTY Apparel reviewing my submitted video and details for club verification.
            </label>
          </div>

          {/* Additional Notes */}
          <div>
            <label className="font-body text-[11px] font-medium text-[#0009] tracking-[2.2px] block mb-1.5">
              ADDITIONAL NOTES
            </label>
            <textarea
              name="additionalNotes"
              placeholder="Anything else you'd like us to know?"
              value={formData.additionalNotes}
              onChange={handleInputChange}
              rows={3}
              className="w-full border border-[#0003] bg-[#0000001a] text-gray-900 placeholder:text-gray-400 font-body text-sm px-5 py-3.5 focus:outline-none focus:border-[#B8860B] focus:ring-1 focus:ring-[#B8860B]/20 transition-all rounded-lg resize-none"
              disabled={loading}
            />
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={loading || isUnder13 || applicationsLoading || Boolean(applicationsLoadError) || selectedTierAlreadyApplied}
              className="group w-full relative bg-black text-white font-body text-sm tracking-[0.15em] uppercase px-8 py-4 overflow-hidden disabled:opacity-70 disabled:cursor-not-allowed rounded-lg"
            >
              <span className="absolute inset-0 bg-[#B8860B] translate-y-full group-hover:translate-y-0 transition-transform duration-500 ease-out" />
              <span className="relative z-10 flex items-center justify-center gap-3">
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {getButtonText()}
                  </>
                ) : isUnder13 ? (
                  <>Registration Unavailable</>
                ) : (
                  <>
                    Submit Application
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </span>
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
};

export default MySubmitLift;