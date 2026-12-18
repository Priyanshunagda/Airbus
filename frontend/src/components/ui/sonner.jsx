import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { Toaster as Sonner, toast } from "sonner";
import { useTheme } from "@/context/ThemeContext";

const icons = {
  success: <CircleCheck aria-hidden="true" size={18} />,
  error: <CircleAlert aria-hidden="true" size={18} />,
  info: <Info aria-hidden="true" size={18} />,
  warning: <TriangleAlert aria-hidden="true" size={18} />,
  close: <X aria-hidden="true" size={16} />,
};

function Toaster() {
  const { theme } = useTheme();
  return (
    <Sonner
      theme={theme}
      className="app-toaster"
      position="top-right"
      offset={{ top: 80, right: 24 }}
      mobileOffset={{ top: 76, right: 12, left: 12 }}
      gap={8}
      visibleToasts={3}
      duration={5000}
      closeButton
      icons={icons}
      toastOptions={{ closeButtonAriaLabel: "Dismiss notification" }}
    />
  );
}

export { Toaster, toast };
