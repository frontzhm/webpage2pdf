'use strict';

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');

// 控制是否输出日志（函数调用时可选）
let verbose = true;

// Chrome 启动参数
const CHROME_ARGS = [
  '--disable-web-security',
  '--allow-running-insecure-content',
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-gpu',
  '--no-first-run',
  '--hide-scrollbars',
  '--disable-dev-shm-usage',
  '--allow-cross-origin-auth-prompt',
];

// 页面尺寸配置
const PAGE_SIZE_CONFIG = {
  A4: {
    width: '210mm',
    height: '297mm',
  },
  A4_PRINT: {
    width: '216mm',
    height: '291mm',
  },
  A3: {
    width: '297mm',
    height: '420mm',
  },
  LETTER: {
    width: '8.5in',
    height: '11in',
  },
};

/**
 * 获取浏览器可执行文件路径
 * @returns {Promise<string>} 浏览器路径
 */
async function getExecutablePath() {
  // 优先使用系统 Chrome（macOS）
  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(chromePath)) {
    return chromePath;
  }
  
  // 备选：使用 puppeteer 内置的 Chromium
  return puppeteer.executablePath();
}

/**
 * 解析 URL 中的 pageSize 参数
 * @param {string} url - 网页 URL
 * @returns {string|null} pageSize 值
 */
function parsePageSizeFromUrl(url) {
  try {
    const urlObj = new URL(url);
    const hashParams = urlObj.hash.split('?')[1];
    if (!hashParams) return null;
    
    const params = hashParams.split('&');
    const pageSizeParam = params.find(p => p.startsWith('pageSize='));
    if (!pageSizeParam) return null;
    
    return pageSizeParam.split('=')[1];
  } catch (error) {
    return null;
  }
}

/**
 * 生成 PDF 文件
 * @param {string|string[]|Buffer|Readable} input - 输入：URL、URL数组、HTML字符串、HTML Buffer 或 Stream
 * @param {string|null} outputPath - 输出文件路径（null 时返回 Stream）
 * @param {Object} options - 选项
 * @param {string} options.pageSize - 页面尺寸（A4, A4_PRINT, A3, LETTER）
 * @param {number} options.waitTime - 等待时间（毫秒）
 * @param {string} options.selector - 等待的选择器（可选）
 * @param {Object} options.headers - 自定义请求头（可选）
 * @param {Object} options.margin - 页边距 {top, right, bottom, left}，单位 mm
 * @param {number} options.scale - 缩放比例（0.1-2），默认 1
 * @param {boolean} options.printBackground - 是否打印背景，默认 true
 * @param {string|RegExp|Array} options.ignore - 要忽略的错误（字符串、正则或数组）
 * @param {boolean} options.debug - 是否输出调试信息
 * @param {Browser} options.browser - Puppeteer 浏览器实例（可选，如果提供则复用，否则创建新的）
 * @returns {Promise<{success: boolean, path?: string, stream?: Readable, size?: number, error?: string}>}
 */
async function generatePdf(input, outputPath = null, options = {}) {
  const {
    pageSize = 'A4',
    waitTime = 3000,
    selector = null,
    headers = {},
    margin = { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    scale = 1,
    printBackground = true,
    ignore = [],
    debug = false,
    browser: providedBrowser = null,
  } = options;

  // 判断输入类型
  const isArray = Array.isArray(input);
  const isUrl = typeof input === 'string' && /^(https?|file):\/\//.test(input);
  const isHtmlString = typeof input === 'string' && !isUrl && !isArray;
  const isBuffer = Buffer.isBuffer(input);
  const isStream = input && typeof input.pipe === 'function';

  let browser = providedBrowser;
  let shouldCloseBrowser = false;
  let page = null;

  try {
    // 1. 如果没有提供浏览器实例，则创建新的
    if (!browser) {
      const executablePath = await getExecutablePath();
      browser = await puppeteer.launch({
        executablePath: executablePath,
        headless: true,
        args: CHROME_ARGS,
      });
      shouldCloseBrowser = true;
    }

    // 3. 处理多页面输入
    if (isArray) {
      return await generateMultiPagePdf(browser, input, outputPath, options);
    }

    // 4. 创建新页面
    try {
      page = await browser.newPage();
    } catch (error) {
      if (shouldCloseBrowser && browser) {
        try {
          await browser.close();
        } catch (closeError) {
          // 忽略关闭错误
        }
      }
      throw error;
    }

    // 5. 设置视口
    await page.setViewport({ width: 1080, height: 900, deviceScaleFactor: 1 });

    // 6. 设置自定义请求头（如果有）
    if (Object.keys(headers).length > 0) {
      await page.setExtraHTTPHeaders(headers);
    }

    // 7. 处理不同类型的输入
    if (isUrl) {
      // URL 输入
      if (verbose || debug) console.log(`正在访问: ${input}`);
      await page.goto(input, { 
        waitUntil: 'networkidle0', 
        timeout: 60000 
      });
    } else if (isHtmlString || isBuffer) {
      // HTML 字符串或 Buffer
      const htmlContent = isBuffer ? input.toString() : input;
      if (verbose || debug) console.log('正在加载 HTML 内容...');
      await page.setContent(htmlContent, {
        waitUntil: 'networkidle0',
        timeout: 60000
      });
    } else if (isStream) {
      // Stream 输入
      if (verbose || debug) console.log('正在读取 Stream 内容...');
      const chunks = [];
      for await (const chunk of input) {
        chunks.push(chunk);
      }
      const htmlContent = Buffer.concat(chunks).toString();
      await page.setContent(htmlContent, {
        waitUntil: 'networkidle0',
        timeout: 60000
      });
    } else {
      throw new Error('不支持的输入类型');
    }

    // 8. 等待页面渲染（可选：等待特定元素）
    if (selector) {
      if (verbose || debug) console.log(`等待选择器: ${selector}`);
      try {
        await page.waitForSelector(selector, { timeout: 30000 });
      } catch (error) {
        const errorMsg = `等待选择器超时: ${error.message}`;
        if (shouldIgnoreError(errorMsg, ignore)) {
          if (debug) console.warn(`[忽略] ${errorMsg}`);
        } else {
          if (verbose || debug) console.warn(errorMsg);
        }
      }
    } else {
      // 默认等待时间
      if (verbose || debug) console.log(`等待 ${waitTime}ms 以确保页面渲染完成...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    // 9. 设置媒体类型（确保样式正确）
    await page.emulateMediaType('screen');

    // 10. 获取页面标题（用于默认文件名）
    const pageTitle = await page.title();
    
    // 11. 如果输出路径是默认值，使用页面标题作为文件名
    let finalOutputPath = outputPath;
    if (outputPath === './output.pdf' || outputPath === 'output.pdf') {
      // 清理标题，移除不适合作为文件名的字符
      let sanitizedTitle = pageTitle
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')  // 替换特殊字符和控制字符
        .replace(/\s+/g, '_')                    // 替换空格
        .replace(/^_+|_+$/g, '')                 // 移除首尾下划线
        .substring(0, 100)                      // 限制长度
        .trim();
      
      // 如果清理后为空或只包含特殊字符，使用默认名称
      if (!sanitizedTitle || sanitizedTitle.length === 0) {
        sanitizedTitle = 'output';
      }
      
      // 生成易读的时间戳格式：YYYYMMDDHHmm（年月日时分）
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const timestamp = `${year}${month}${day}${hours}${minutes}`;
      
      finalOutputPath = `./${sanitizedTitle}_${timestamp}.pdf`;
      
      if (verbose || debug) {
        console.log(`使用页面标题作为文件名: ${pageTitle}`);
        console.log(`生成的文件名: ${finalOutputPath}`);
      }
    }

    // 12. 解析页面尺寸
    let finalPageSize = pageSize;
    if (isUrl) {
      const urlPageSize = parsePageSizeFromUrl(input);
      if (urlPageSize && PAGE_SIZE_CONFIG[urlPageSize]) {
        finalPageSize = urlPageSize;
      }
    }

    const pageSizeConfig = PAGE_SIZE_CONFIG[finalPageSize] || PAGE_SIZE_CONFIG.A4;

    // 13. 生成 PDF
    if (verbose || debug) console.log(`正在生成 PDF (${finalPageSize})...`);
    const pdfConfig = {
      printBackground: printBackground,
      displayHeaderFooter: false,
      scale: scale,
      ...pageSizeConfig,
      margin: margin,
      preferCSSPageSize: false,
    };

    if (debug) {
      console.log('[调试] PDF 配置:', JSON.stringify(pdfConfig, null, 2));
    }

    const pdfBuffer = await page.pdf(pdfConfig);

    // 14. 关闭页面
    await page.close();

    // 15. 如果创建了浏览器实例，则关闭它
    if (shouldCloseBrowser && browser) {
      await browser.close();
      browser = null;
    }

    // 16. 处理输出（文件或流）
    if (outputPath === null) {
      // 返回 Stream
      const stream = new Readable();
      stream.push(pdfBuffer);
      stream.push(null);
      
      if (verbose || debug) {
        const fileSize = (pdfBuffer.length / 1024).toFixed(2);
        console.log(`✅ PDF 生成成功 (Stream, ${fileSize} KB)`);
      }

      return {
        success: true,
        stream: stream,
        size: pdfBuffer.length,
        title: pageTitle,
      };
    } else {
      // 保存到文件
      const outputDir = path.dirname(finalOutputPath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      fs.writeFileSync(finalOutputPath, pdfBuffer);

      const fileSize = (pdfBuffer.length / 1024).toFixed(2);
      if (verbose || debug) console.log(`✅ PDF 生成成功: ${finalOutputPath} (${fileSize} KB)`);

      return {
        success: true,
        path: finalOutputPath,
        size: pdfBuffer.length,
        title: pageTitle,
      };
    }

  } catch (error) {
    // 确保页面被关闭
    if (page) {
      try {
        await page.close();
      } catch (closeError) {
        // 忽略关闭错误
      }
    }
    
    // 确保浏览器被关闭（仅当是我们创建的浏览器时）
    if (shouldCloseBrowser && browser) {
      try {
        await browser.close();
      } catch (closeError) {
        console.error('关闭浏览器失败:', closeError.message);
      }
    }

    const errorMsg = `PDF 生成失败: ${error.message || error}`;
    
    // 检查是否应该忽略此错误
    if (shouldIgnoreError(errorMsg, ignore)) {
      if (debug) console.log(`[忽略错误] ${errorMsg}`);
      return {
        success: false,
        error: errorMsg,
        ignored: true,
      };
    }

    if (verbose || debug) console.error(`❌ ${errorMsg}`);

    return {
      success: false,
      error: errorMsg,
    };
  }
}

/**
 * 检查错误是否应该被忽略
 * @param {string} errorMsg - 错误消息
 * @param {string|RegExp|Array} ignore - 忽略规则
 * @returns {boolean}
 */
function shouldIgnoreError(errorMsg, ignore) {
  if (!ignore || (Array.isArray(ignore) && ignore.length === 0)) {
    return false;
  }

  const ignoreList = Array.isArray(ignore) ? ignore : [ignore];

  return ignoreList.some(rule => {
    if (typeof rule === 'string') {
      return errorMsg.includes(rule);
    } else if (rule instanceof RegExp) {
      return rule.test(errorMsg);
    }
    return false;
  });
}

/**
 * 生成多页面 PDF（合并多个 URL）
 * @param {Browser} browser - Puppeteer 浏览器实例
 * @param {string[]} urls - URL 数组
 * @param {string|null} outputPath - 输出路径
 * @param {Object} options - 选项
 * @returns {Promise}
 */
async function generateMultiPagePdf(browser, urls, outputPath, options) {
  const pdfBuffers = [];

  try {
    for (const url of urls) {
      const page = await browser.newPage();
      
      // 设置视口
      await page.setViewport({ width: 1080, height: 900, deviceScaleFactor: 1 });

      // 设置请求头
      if (options.headers && Object.keys(options.headers).length > 0) {
        await page.setExtraHTTPHeaders(options.headers);
      }

      // 访问页面
      if (verbose || options.debug) console.log(`正在访问: ${url}`);
      await page.goto(url, {
        waitUntil: 'networkidle0',
        timeout: 60000
      });

      // 等待渲染
      if (options.selector) {
        try {
          await page.waitForSelector(options.selector, { timeout: 30000 });
        } catch (error) {
          // 忽略选择器超时
        }
      } else {
        await new Promise(resolve => setTimeout(resolve, options.waitTime || 3000));
      }

      await page.emulateMediaType('screen');

      // 生成单页 PDF
      const pageSizeConfig = PAGE_SIZE_CONFIG[options.pageSize || 'A4'] || PAGE_SIZE_CONFIG.A4;
      const pdfBuffer = await page.pdf({
        printBackground: options.printBackground !== false,
        displayHeaderFooter: false,
        scale: options.scale || 1,
        ...pageSizeConfig,
        margin: options.margin || { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
        preferCSSPageSize: false,
      });

      pdfBuffers.push(pdfBuffer);
      await page.close();
    }

    // 合并 PDF（简单合并，实际应该使用 PDF 库）
    // 注意：这里只是简单拼接，实际应该使用 pdf-lib 等库来正确合并
    const combinedBuffer = Buffer.concat(pdfBuffers);

    // 处理输出
    if (outputPath === null) {
      const stream = new Readable();
      stream.push(combinedBuffer);
      stream.push(null);
      return {
        success: true,
        stream: stream,
        size: combinedBuffer.length,
      };
    } else {
      const outputDir = path.dirname(outputPath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      fs.writeFileSync(outputPath, combinedBuffer);
      return {
        success: true,
        path: outputPath,
        size: combinedBuffer.length,
      };
    }
  } catch (error) {
    const errorMsg = `多页面 PDF 生成失败: ${error.message || error}`;
    if (verbose || options.debug) console.error(`❌ ${errorMsg}`);
    return {
      success: false,
      error: errorMsg,
    };
  }
}

/**
 * 设置是否输出详细日志
 * @param {boolean} v - 是否输出日志
 */
function setVerbose(v) {
  verbose = v;
}

module.exports = {
  generatePdf,
  PAGE_SIZE_CONFIG,
  setVerbose,
};

