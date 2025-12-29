"""
@Description :   全国博物馆名录爬取（自动翻页）
@Author      :   tqychy 
@Time        :   2025/10/21 17:29:36
"""
import csv
import math
import os
import re
import time
from contextlib import suppress

from selenium import webdriver
from selenium.common.exceptions import (NoSuchElementException,
                                        StaleElementReferenceException,
                                        TimeoutException)
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

with suppress(Exception):
    from fake_useragent import UserAgent

URL = r"http://gl.ncha.gov.cn/#/Industry/Collection-unit?title=%E5%85%A8%E5%9B%BD%E5%8D%9A%E7%89%A9%E9%A6%86%E5%90%8D%E5%BD%95"


def init_driver(headless: bool = False) -> webdriver.Chrome:
    options = webdriver.ChromeOptions()
    ua_str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0 Safari/537.36"
    with suppress(Exception):
        ua_str = UserAgent().random
    options.add_argument(f"user-agent={ua_str}")
    # 混合内容/证书相关
    options.add_argument("--ignore-certificate-errors")
    options.add_argument("--allow-insecure-localhost")
    options.add_argument("--allow-running-insecure-content")
    options.add_argument("--disable-web-security")
    options.set_capability("acceptInsecureCerts", True)
    # 降低自动化标识
    options.add_experimental_option("excludeSwitches", ["enable-automation"])
    options.add_experimental_option('useAutomationExtension', False)
    # 关闭图片加载以少量提速（可选）
    options.add_experimental_option("prefs", {
        "profile.managed_default_content_settings.images": 1,
        "profile.default_content_setting_values.mixed_script": 1
    })
    if headless:
        options.add_argument("--headless=new")
    driver = webdriver.Chrome(options=options)
    driver.set_page_load_timeout(60)
    driver.set_script_timeout(60)
    driver.maximize_window()
    return driver


def wait_for_table(driver, timeout=30):
    # 等待表格主体出现
    WebDriverWait(driver, timeout).until(
        EC.presence_of_element_located(
            (By.CSS_SELECTOR, "div.el-table__body-wrapper tbody"))
    )
    # 等待首行可见
    WebDriverWait(driver, timeout).until(
        EC.visibility_of_element_located(
            (By.CSS_SELECTOR, "div.el-table__body-wrapper tbody tr"))
    )


def set_page_size_80(driver, timeout=15):
    """
    将分页大小切换为 80 条/页
    """
    try:
        # 打开分页大小下拉
        size_select = WebDriverWait(driver, timeout).until(
            EC.element_to_be_clickable(
                (By.CSS_SELECTOR, ".el-pagination .el-select.el-select--mini .el-input__inner"))
        )
        driver.execute_script("arguments[0].click();", size_select)
        # 选择“80条/页”
        item_80 = WebDriverWait(driver, timeout).until(
            EC.element_to_be_clickable(
                (By.XPATH, "//div[contains(@class,'el-select-dropdown') and contains(@class,'pageclass')]//li[span='80条/页']"))
        )
        driver.execute_script("arguments[0].click();", item_80)
        # 等待表格刷新（等待首行变化或行数>=1）
        time.sleep(0.5)
        wait_for_table(driver, timeout=timeout)
    except TimeoutException:
        # 保持默认 10 条/页
        pass


def get_headers(driver):
    ths = driver.find_elements(
        By.CSS_SELECTOR, ".el-table__header thead th .cell")
    headers = [th.text.strip() for th in ths if th.text.strip()]
    return headers


def parse_rows_on_current_page(driver):
    """
    返回当前页所有行（按表头顺序）的二维数组
    """
    rows_data = []
    rows = driver.find_elements(
        By.CSS_SELECTOR, "div.el-table__body-wrapper tbody tr")
    for r in rows:
        tds = r.find_elements(By.CSS_SELECTOR, "td .cell")
        texts = [td.text.strip() for td in tds]
        if any(texts):
            rows_data.append(texts)
    return rows_data


def get_total_and_pages(driver):
    """
    读取“共 7046 条”和“每页条数”，返回 (total, page_size, pages)
    """
    total_text = driver.find_element(
        By.CSS_SELECTOR, ".el-pagination .el-pagination__total").text
    # 形如：共 7046 条
    m = re.search(r"共\s+(\d+)\s+条", total_text)
    total = int(m.group(1)) if m else 0

    # 页大小
    size_text_el = driver.find_element(
        By.CSS_SELECTOR, ".el-pagination .el-select--mini .el-input__inner")
    size_m = re.search(r"(\d+)条/页", size_text_el.get_attribute("value")
                       or size_text_el.get_attribute("placeholder") or "")
    page_size = int(size_m.group(1)) if size_m else 10

    pages = math.ceil(total / page_size) if page_size else 0
    return total, page_size, pages


def click_next_and_wait(driver, timeout=20):
    """
    点击“下一页”，并等待表格首行变化；若已到末页返回 False
    """
    try:
        next_btn = driver.find_element(
            By.CSS_SELECTOR, ".el-pagination button.btn-next")
        # 检查是否禁用
        if next_btn.get_attribute("disabled"):
            return False
        # 记录当前页首行第2列（省份）+第3列（名称）用于对比
        old_first = ""
        with suppress(Exception):
            old_first = driver.find_element(
                By.CSS_SELECTOR, "div.el-table__body-wrapper tbody tr td:nth-child(3) .cell").text.strip()

        driver.execute_script("arguments[0].click();", next_btn)

        # 等待首行变化或表格刷新
        WebDriverWait(driver, timeout).until(
            lambda d: d.find_element(
                By.CSS_SELECTOR, "div.el-table__body-wrapper tbody tr td:nth-child(3) .cell").text.strip() != old_first
        )
        return True
    except (NoSuchElementException, TimeoutException, StaleElementReferenceException):
        # 可能页面刷新较慢，再尝试一次简单等待
        time.sleep(1.0)
        return False


def crawl_to_csv(output_csv: str, headless=False):
    driver = init_driver(headless=headless)
    try:
        driver.get(URL)
        wait_for_table(driver, timeout=40)
        set_page_size_80(driver, timeout=20)

        headers = get_headers(driver)
        # 如果表头含有“操作”等空列，已在 get_headers 里过滤了空白

        total, page_size, pages = get_total_and_pages(driver)
        print(f"总记录: {total}, 每页: {page_size}, 预计页数: {pages}")

        # 写入 CSV
        os.makedirs(os.path.dirname(output_csv), exist_ok=True)
        with open(output_csv, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(headers)

            current_page = 1
            while True:
                # 解析当前页
                rows = parse_rows_on_current_page(driver)
                for row in rows:
                    writer.writerow(row)

                print(
                    f"完成第 {current_page} / {pages} 页，累计写入 {current_page * len(rows)} 条（本页 {len(rows)}）")

                # 末页或页数未知时退出
                if pages and current_page >= pages:
                    break

                moved = click_next_and_wait(driver, timeout=30)
                if not moved:
                    break
                current_page += 1

        print(f"完成！CSV 已保存：{output_csv}")
    finally:
        with suppress(Exception):
            driver.quit()


if __name__ == "__main__":
    # 输出到当前脚本同目录下
    out_csv = os.path.join(os.path.dirname(__file__), "museums.csv")
    crawl_to_csv(out_csv, headless=False)
