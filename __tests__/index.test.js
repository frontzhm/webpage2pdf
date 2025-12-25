'use strict';

const { generatePdf, PAGE_SIZE_CONFIG, setVerbose } = require('../index.js');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

// 关闭详细日志
setVerbose(false);

describe('webpage2pdf', () => {
  const testOutputDir = path.join(__dirname, '../test-output');
  let sharedBrowser = null;

  // 清理测试输出目录和启动浏览器
  beforeAll(async () => {
    if (!fs.existsSync(testOutputDir)) {
      fs.mkdirSync(testOutputDir, { recursive: true });
    }

    // 启动共享浏览器实例
    // 优先使用系统 Chrome（macOS）
    const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const executablePath = fs.existsSync(chromePath) ? chromePath : puppeteer.executablePath();

    sharedBrowser = await puppeteer.launch({
      executablePath: executablePath,
      headless: true,
      args: [
        '--disable-web-security',
        '--allow-running-insecure-content',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
        '--no-first-run',
        '--hide-scrollbars',
        '--disable-dev-shm-usage',
        '--allow-cross-origin-auth-prompt',
      ],
    });
  });

  afterAll(async () => {
    // 关闭共享浏览器实例
    if (sharedBrowser) {
      try {
        await sharedBrowser.close();
      } catch (error) {
        console.error('关闭浏览器失败:', error.message);
      }
    }

    // 清理测试文件（可选）
    // fs.rmSync(testOutputDir, { recursive: true, force: true });
  });

  describe('PAGE_SIZE_CONFIG', () => {
    test('应该包含所有预定义的页面尺寸', () => {
      expect(PAGE_SIZE_CONFIG).toHaveProperty('A4');
      expect(PAGE_SIZE_CONFIG).toHaveProperty('A4_PRINT');
      expect(PAGE_SIZE_CONFIG).toHaveProperty('A3');
      expect(PAGE_SIZE_CONFIG).toHaveProperty('LETTER');
    });

    test('A4 尺寸应该正确', () => {
      expect(PAGE_SIZE_CONFIG.A4).toEqual({
        width: '210mm',
        height: '297mm',
      });
    });
  });

  describe('generatePdf - URL 输入', () => {
    test('应该能够从 URL 生成 PDF', async () => {
      const outputPath = path.join(testOutputDir, 'test-url.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.path).toBe(outputPath);
      expect(result.size).toBeGreaterThan(0);
      expect(fs.existsSync(outputPath)).toBe(true);
    }, 60000);

    test('应该使用页面标题作为默认文件名', async () => {
      // 使用默认值 './output.pdf' 来触发自动文件名生成
      const result = await generatePdf('https://www.baidu.com', './output.pdf', {
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.title).toBeTruthy();
      expect(result.path).toBeTruthy();
      // 验证文件名包含页面标题和时间戳
      expect(result.path).toMatch(/^\.\/.*_\d{12}\.pdf$/);
      // 清理测试文件
      if (result.path && fs.existsSync(result.path)) {
        fs.unlinkSync(result.path);
      }
    }, 60000);

    test('应该支持自定义页面尺寸', async () => {
      const outputPath = path.join(testOutputDir, 'test-size.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        pageSize: 'A4_PRINT',
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.path).toBe(outputPath);
    }, 60000);

    test('应该支持自定义请求头', async () => {
      const outputPath = path.join(testOutputDir, 'test-headers.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        headers: {
          'X-Custom-Header': 'test-value',
        },
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
    }, 60000);

    test('应该支持等待选择器', async () => {
      const outputPath = path.join(testOutputDir, 'test-selector.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        selector: 'body',
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
    }, 60000);
  });

  describe('generatePdf - HTML 字符串输入', () => {
    test('应该能够从 HTML 字符串生成 PDF', async () => {
      const html = `
        <html>
          <head><title>Test Page</title></head>
          <body>
            <h1>Hello World</h1>
            <p>This is a test page.</p>
          </body>
        </html>
      `;
      const outputPath = path.join(testOutputDir, 'test-html.pdf');
      const result = await generatePdf(html, outputPath, {
        waitTime: 1000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.path).toBe(outputPath);
      expect(fs.existsSync(outputPath)).toBe(true);
    }, 30000);

    test('应该能够从 HTML Buffer 生成 PDF', async () => {
      const html = '<html><body><h1>Test</h1></body></html>';
      const htmlBuffer = Buffer.from(html);
      const outputPath = path.join(testOutputDir, 'test-buffer.pdf');
      const result = await generatePdf(htmlBuffer, outputPath, {
        waitTime: 1000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.path).toBe(outputPath);
    }, 30000);
  });

  describe('generatePdf - 流式输出', () => {
    test('应该能够返回 Stream', async () => {
      const result = await generatePdf('https://www.baidu.com', null, {
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.stream).toBeDefined();
      expect(result.stream.readable).toBe(true);
      expect(result.size).toBeGreaterThan(0);
    }, 60000);
  });

  describe('generatePdf - 多页面合并', () => {
    test('应该能够合并多个 URL', async () => {
      const urls = ['https://www.baidu.com', 'https://www.baidu.com'];
      const outputPath = path.join(testOutputDir, 'test-merge.pdf');
      const result = await generatePdf(urls, outputPath, {
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
      expect(result.path).toBe(outputPath);
      expect(result.size).toBeGreaterThan(0);
    }, 120000);
  });

  describe('generatePdf - 错误处理', () => {
    test('应该处理无效 URL', async () => {
      const result = await generatePdf(
        'http://invalid-url-that-does-not-exist-12345.com',
        path.join(testOutputDir, 'test-error.pdf'),
        {
          waitTime: 1000,
          browser: sharedBrowser,
        },
      );

      expect(result.success).toBe(false);
      expect(result.error).toBeTruthy();
    }, 30000);

    test('应该支持错误忽略', async () => {
      const result = await generatePdf(
        'https://www.baidu.com',
        path.join(testOutputDir, 'test-ignore.pdf'),
        {
          ignore: ['timeout'],
          waitTime: 2000,
          browser: sharedBrowser,
        },
      );

      // 即使有可忽略的错误，也应该成功
      expect(result.success).toBe(true);
    }, 60000);
  });

  describe('generatePdf - 配置选项', () => {
    test('应该支持自定义边距', async () => {
      const outputPath = path.join(testOutputDir, 'test-margin.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
    }, 60000);

    test('应该支持缩放比例', async () => {
      const outputPath = path.join(testOutputDir, 'test-scale.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        scale: 0.8,
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
    }, 60000);

    test('应该支持 printBackground 选项', async () => {
      const outputPath = path.join(testOutputDir, 'test-background.pdf');
      const result = await generatePdf('https://www.baidu.com', outputPath, {
        printBackground: false,
        waitTime: 2000,
        browser: sharedBrowser,
      });

      expect(result.success).toBe(true);
    }, 60000);
  });

  describe('setVerbose', () => {
    test('应该能够设置日志输出', () => {
      setVerbose(true);
      expect(() => setVerbose(false)).not.toThrow();
    });
  });
});
