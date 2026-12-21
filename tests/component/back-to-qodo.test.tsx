// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BackToQodo } from "@/components/BackToQodo";

describe("return to the Qodo workspace", () => {
  it.each([
    ["ar", "رجوع إلى مساحة عمل Qodo"],
    ["en", "Back to Qodo workspace"],
  ] as const)("is a named same-tab home link with %s selected", (lang, label) => {
    render(<BackToQodo lang={lang} />);
    const link = screen.getByRole("link", { name: label });
    expect(link).toHaveAttribute("href", "https://qodo-production.up.railway.app/");
    expect(link).not.toHaveAttribute("target");
    expect(link).toHaveTextContent("Qodo");
  });
});
