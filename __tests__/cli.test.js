'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

describe('CLI 命令行工具', () => {
  const cliPath = path.join(__dirname, '../bin/webpage2pdf');

  test('应该显示帮助信息', () => {
    return new Promise((resolve, reject) => {
      const child = spawn('node', [cliPath, '--help']);
      let output = '';

      child.stdout.on('data', (data) => {
        output += data.toString();
      });

      child.on('close', (code) => {
        expect(output).toContain('Usage:');
        expect(output).toContain('webpage2pdf');
        resolve();
      });

      child.on('error', reject);
    });
  });

  test('应该显示版本信息', () => {
    return new Promise((resolve, reject) => {
      const child = spawn('node', [cliPath, '--version']);
      let output = '';

      child.stdout.on('data', (data) => {
        output += data.toString();
      });

      child.on('close', (code) => {
        expect(output.trim()).toMatch(/^\d+\.\d+\.\d+$/);
        resolve();
      });

      child.on('error', reject);
    });
  });

  test('应该处理无效 URL', () => {
    return new Promise((resolve, reject) => {
      const child = spawn('node', [cliPath, 'invalid-url']);
      let errorOutput = '';

      child.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      child.on('close', (code) => {
        expect(code).not.toBe(0);
        expect(errorOutput).toContain('无效的 URL');
        resolve();
      });

      child.on('error', reject);
    });
  });

  test('应该处理无效的页面尺寸', () => {
    return new Promise((resolve, reject) => {
      const child = spawn('node', [cliPath, 'https://www.baidu.com', '-s', 'INVALID']);
      let errorOutput = '';

      child.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      child.on('close', (code) => {
        expect(code).not.toBe(0);
        expect(errorOutput).toContain('无效的页面尺寸');
        resolve();
      });

      child.on('error', reject);
    });
  });
});

