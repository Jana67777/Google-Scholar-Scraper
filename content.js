// content.js
console.log('Google Scholar Scraper Content Script Loaded');

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'loadAll') {
    loadAllArticles().then((count) => {
      chrome.runtime.sendMessage({ action: 'loadAllComplete', count: count });
    }).catch((err) => {
      console.error('Error loading articles:', err);
      chrome.runtime.sendMessage({ action: 'error', message: err.message });
    });
    return true; // Keep channel open for async response
  } else if (request.action === 'scrape') {
    const data = scrapeData();
    sendResponse({ data: data });
  }
});

async function loadAllArticles() {
  let moreBtn = document.getElementById('gsc_bpf_more');
  
  while (moreBtn && !moreBtn.disabled && window.getComputedStyle(moreBtn).display !== 'none') {
    console.log('Clicking Show More...');
    moreBtn.click();
    
    // Notify popup of progress
    const currentCount = document.querySelectorAll('.gsc_a_tr').length;
    chrome.runtime.sendMessage({ action: 'loadAllProgress', count: currentCount });
    
    // Wait for loading to finish
    await waitForLoad();
    
    // Re-select button in case DOM changed
    moreBtn = document.getElementById('gsc_bpf_more');
  }
  
  return document.querySelectorAll('.gsc_a_tr').length;
}

function waitForLoad() {
  return new Promise((resolve) => {
    let attempts = 0;
    const interval = setInterval(() => {
      const btn = document.getElementById('gsc_bpf_more');
      
      // If button is gone, loading is done (no more pages)
      if (!btn) {
        clearInterval(interval);
        resolve();
        return;
      }
      
      // If button is enabled, loading finished for this page
      if (!btn.disabled) {
        clearInterval(interval);
        resolve();
        return;
      }
      
      attempts++;
      if (attempts > 40) { // 20 seconds timeout
        clearInterval(interval);
        resolve(); 
      }
    }, 500);
  });
}

function scrapeData() {
  const rows = document.querySelectorAll('.gsc_a_tr');
  const results = [];
  
  rows.forEach(row => {
    const titleEl = row.querySelector('.gsc_a_at');
    const metaEls = row.querySelectorAll('.gs_gray'); // Authors and Journal are usually here
    const yearEl = row.querySelector('.gsc_a_y');
    const citationEl = row.querySelector('.gsc_a_ac');
    
    let title = titleEl ? titleEl.innerText : '';
    let link = titleEl ? titleEl.href : '';
    let authors = metaEls.length > 0 ? metaEls[0].innerText : '';
    let journal = metaEls.length > 1 ? metaEls[1].innerText : '';
    let year = yearEl ? yearEl.innerText : '';
    let citations = citationEl ? citationEl.innerText : '';
    
    // Clean up citation count (sometimes it has a *)
    citations = citations.replace('*', '').trim();

    results.push({
      title,
      authors,
      journal,
      year,
      citations,
      link
    });
  });
  
  return results;
}
