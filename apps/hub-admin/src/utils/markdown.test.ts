import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown';

describe('企业 README Markdown 展示', () => {
  it('渲染标题、列表、代码块和表格，而不是空的通用指南', () => {
    const html = renderMarkdown(
      '# Jira MCP\n\n- 工单查询\n\n```sh\nharness add jira\n```\n\n| 参数 | 用途 |\n| --- | --- |\n| URL | 服务地址 |',
    );
    expect(html).toContain('<h1>Jira MCP</h1>');
    expect(html).toContain('<li>工单查询</li>');
    expect(html).toContain('<pre><code class="language-sh">');
    expect(html).toContain('<table>');
  });

  it('不执行来源 HTML、内联事件或危险链接', () => {
    const html = renderMarkdown(
      '<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[脚本](javascript:alert%281%29)\n\n[文件](file:///C:/secret)',
    );
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img ');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('href="file:');
    expect(html).toContain('&lt;script&gt;');
  });

  it('外部链接新窗打开且隔离 opener，图片不自动请求远端', () => {
    const html = renderMarkdown(
      '[文档](https://wiki.intra/help)\n\n![架构](https://tracker.invalid/pixel)',
    );
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('https://tracker.invalid/pixel');
    expect(html).toContain('架构');
  });
});
