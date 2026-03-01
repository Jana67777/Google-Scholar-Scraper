document.addEventListener('DOMContentLoaded', () => {
    const loadAllBtn = document.getElementById('loadAll');
    const scrapeBtn = document.getElementById('scrape');
    const downloadBtn = document.getElementById('download');
    const statusDiv = document.getElementById('status');
  
    let scrapedData = [];
  
    function setStatus(text) {
      statusDiv.textContent = text;
    }

    async function ensureContentScript(tabId) {
        try {
            await chrome.scripting.executeScript({
                target: { tabId: tabId },
                files: ['content.js']
            });
            console.log('Content script injected manually.');
            return true;
        } catch (err) {
            console.error('Failed to inject script:', err);
            return false;
        }
    }
  
    loadAllBtn.addEventListener('click', async () => {
      loadAllBtn.disabled = true;
      setStatus('Loading all articles... this may take a while.');
      
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        setStatus('Error: No active tab found.');
        return;
      }
  
      chrome.tabs.sendMessage(tab.id, { action: 'loadAll' }, async (response) => {
        if (chrome.runtime.lastError) {
          const errMsg = chrome.runtime.lastError.message;
          // Try to inject script if connection failed
          if (errMsg.includes('Receiving end does not exist') || errMsg.includes('Could not establish connection')) {
             setStatus('Injecting script... please wait.');
             const injected = await ensureContentScript(tab.id);
             if (injected) {
                 // Try again after injection
                 setTimeout(() => {
                     chrome.tabs.sendMessage(tab.id, { action: 'loadAll' }, (resp2) => {
                        if (chrome.runtime.lastError) {
                            setStatus('Error after retry: ' + chrome.runtime.lastError.message);
                            loadAllBtn.disabled = false;
                        } else {
                            // Success on retry
                             if (resp2 && resp2.status === 'loading') {
                                 // waiting for completion message
                             }
                        }
                     });
                 }, 500); // Wait a bit for script to initialize
                 return;
             }
          }
          
          setStatus('Error: ' + errMsg);
          loadAllBtn.disabled = false;
        } else if (response && response.status === 'loading') {
          // Wait for completion message from content script
        }
      });
    });
  
    scrapeBtn.addEventListener('click', async () => {
      scrapeBtn.disabled = true;
      setStatus('Scraping data...');
      
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      chrome.tabs.sendMessage(tab.id, { action: 'scrape' }, async (response) => {
        if (chrome.runtime.lastError) {
            const errMsg = chrome.runtime.lastError.message;
             // Try to inject script if connection failed
            if (errMsg.includes('Receiving end does not exist') || errMsg.includes('Could not establish connection')) {
                 setStatus('Injecting script... please wait.');
                 const injected = await ensureContentScript(tab.id);
                 if (injected) {
                     // Try again after injection
                     setTimeout(() => {
                         chrome.tabs.sendMessage(tab.id, { action: 'scrape' }, (resp2) => {
                            if (chrome.runtime.lastError) {
                                setStatus('Error after retry: ' + chrome.runtime.lastError.message);
                                scrapeBtn.disabled = false;
                            } else {
                                handleScrapeResponse(resp2);
                            }
                         });
                     }, 500);
                     return;
                 }
            }

            setStatus('Error: ' + errMsg);
            scrapeBtn.disabled = false;
            return;
        }

        handleScrapeResponse(response);
      });
    });

    function handleScrapeResponse(response) {
        if (response && response.data) {
          scrapedData = response.data;
          setStatus(`Scraped ${scrapedData.length} articles.`);
          downloadBtn.classList.remove('hidden');
          scrapeBtn.disabled = false;
        } else {
          setStatus('No data found or error occurred.');
          scrapeBtn.disabled = false;
        }
    }
  
    downloadBtn.addEventListener('click', () => {
      if (!scrapedData.length) return;
      
      // Convert to CSV
      const headers = ['Title', 'Authors', 'Journal', 'Citations', 'Year', 'Link'];
      const csvContent = [
        headers.join(','),
        ...scrapedData.map(row => {
          return headers.map(header => {
            let val = row[header.toLowerCase()] || '';
            // Escape quotes and wrap in quotes
            val = val.toString().replace(/"/g, '""');
            return `"${val}"`;
          }).join(',');
        })
      ].join('\n');
  
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'scholar_data.csv';
      a.click();
      URL.revokeObjectURL(url);
    });
  
    // Listen for messages from content script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'loadAllComplete') {
        setStatus(`Loaded all articles. Total count: ${message.count}`);
        loadAllBtn.disabled = false;
        scrapeBtn.disabled = false;
        scrapeBtn.classList.remove('secondary');
      } else if (message.action === 'loadAllProgress') {
        setStatus(`Loading... Current count: ${message.count}`);
      }
    });
  });
