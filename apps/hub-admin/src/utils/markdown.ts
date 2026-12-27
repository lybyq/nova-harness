import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false });
const validateLink = markdown.validateLink.bind(markdown);
// 文档不应触发脚本、文件协议或相对地址导航；图片也不自动请求远端资源。
markdown.validateLink = (url: string) => validateLink(url) && /^(https?:\/\/|mailto:|#)/i.test(url);
const renderLink = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  if (!tokens[index]?.attrGet('href')?.startsWith('#')) {
    tokens[index]?.attrSet('target', '_blank');
    tokens[index]?.attrSet('rel', 'noopener noreferrer');
  }
  return (
    renderLink?.(tokens, index, options, env, renderer) ??
    renderer.renderToken(tokens, index, options)
  );
};
markdown.renderer.rules.image = (tokens, index) =>
  `<span class="markdown-image-note">[图片：${markdown.utils.escapeHtml(tokens[index]?.content || '文档插图')}]</span>`;

/**
 * 将来源 README 转为可展示 Markdown，禁用原始 HTML、危险链接与远端图片自动加载。
 * @param content 已经过文档长度限制的来源文本。
 * @returns 仅由解析器生成的 HTML；禁止绕过该函数将来源原文传入 v-html。
 */
export function renderMarkdown(content: string): string {
  return markdown.render(content);
}
