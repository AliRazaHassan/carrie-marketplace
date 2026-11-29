import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ChatText } from "@/components/client/chat-text";
it("renders old model bold markers and local product links cleanly", () => {
 const html=renderToStaticMarkup(createElement(ChatText,{text:'### Product\n**Description**: Real listing. [View](/products/yoga-mat)'}));
 expect(html).toContain('<strong>Description</strong>'); expect(html).not.toContain('**'); expect(html).not.toContain('###'); expect(html).toContain('href="/products/yoga-mat"');
});
it("does not interpret HTML or executable/external Markdown links", () => {
 const html=renderToStaticMarkup(createElement(ChatText,{text:'<img src=x onerror=alert(1)> [pay](https://evil.example) [bad](javascript:alert)'}));
 expect(html).not.toContain('<img'); expect(html).not.toContain('<a '); expect(html).toContain('&lt;img');
});
