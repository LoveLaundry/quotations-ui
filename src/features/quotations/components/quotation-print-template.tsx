import React from 'react'
import { type Quotation, type QuotationLineItem, type QuotationSpecification } from '../../../types/quotation'
import { COMPANY } from '../../../config/company'
import { formatCalendarDate } from '../../../lib/time'
import {
  type QuotationSectionGroup,
  groupQuotationItems,
  pairQuotationSections,
  sumItemPrices,
} from '../lib/quotation-sections'

interface QuotationPrintTemplateProps {
  quotation: Quotation
}

const printStyles = `
  @media print {
    /* The shell and stage around the template must not add their own margins
       on top of the @page margins. */
    .quotation-print-shell,
    .quotation-print-stage {
      margin: 0 !important;
      padding: 0 !important;
      min-height: 0 !important;
      background: #FFFFFF !important;
      display: block !important;
    }
    .quotation-print-page {
      margin: 0;
      padding: 0;
      width: 100%;
      min-height: auto;
    }
    @page {
      size: A4;
      margin: 14mm 12mm 16mm;
    }
    .quotation-sheet {
      width: auto;
      min-height: 0;
      margin: 0;
      padding: 0;
      box-shadow: none;
    }
    /* Decorative frame: fixed elements repeat on every printed page. Negative
       offsets push it from the page area out into the page margins. */
    .page-border {
      position: fixed;
      top: -10mm;
      left: -8mm;
      right: -8mm;
      bottom: -12mm;
      border: 2px solid #000000;
      pointer-events: none;
      z-index: 9999;
    }
    .no-print {
      display: none !important;
    }
    .avoid-break {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    table {
      page-break-inside: auto !important;
    }
    thead {
      display: table-header-group !important;
    }
    tfoot {
      display: table-footer-group !important;
    }
    tr {
      page-break-inside: avoid !important;
      page-break-after: auto !important;
      break-inside: avoid !important;
    }
    .section-caption-row {
      page-break-after: avoid !important;
      break-after: avoid !important;
    }
    .item-specs li {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    .section-pair,
    .totals-block {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
  }
  .quotation-print-page {
    color: #000000;
    background: #FFFFFF;
    font-family: "Spectral", Georgia, serif;
  }
  .quotation-sheet {
    width: 210mm;
    min-height: 297mm;
    padding: 15mm;
    box-sizing: border-box;
    position: relative;
    background: #FFFFFF;
    margin: 0 auto 20px auto;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
  }
  .page-border {
    position: absolute;
    top: 10mm;
    left: 10mm;
    right: 10mm;
    bottom: 10mm;
    border: 2px solid #000000;
    pointer-events: none;
  }
  .header-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 3px double #000000;
    padding-bottom: 16px;
    margin-bottom: 20px;
  }
  .logo-section {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .logo-img {
    width: 80px;
    height: 80px;
    object-fit: contain;
    border: 2px solid #000000;
    border-radius: 0;
    padding: 4px;
    background: var(--surface, #FFFFFF);
  }
  .company-info {
    text-align: center;
    flex: 1;
  }
  .company-name {
    font-size: 24px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 2px;
    line-height: 1.2;
    margin: 0 0 4px 0;
    font-family: "Spectral", Georgia, serif;
  }
  .company-tagline {
    font-size: 14px;
    font-weight: 500;
    font-style: italic;
    margin: 0;
    color: var(--text-primary, #000000);
    font-family: "Spectral", Georgia, serif;
  }
  .reg-no {
    font-size: 12px;
    font-weight: 600;
    text-align: right;
    white-space: nowrap;
    border: 1px solid #000000;
    padding: 6px 12px;
    background: var(--surface, #FFFFFF);
    border-radius: 0;
  }
  .services-row {
    display: flex;
    justify-content: center;
    gap: 20px;
    font-size: 11px;
    font-weight: 600;
    border-bottom: 2px solid #000000;
    padding-bottom: 12px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }
  .service-item {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    padding: 4px 8px;
    background: var(--surface, #FFFFFF);
    border: 1px solid #000000;
    border-radius: 0;
  }
  .service-dot {
    width: 8px;
    height: 8px;
    background: #000000;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .contact-row {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 500;
    margin-bottom: 20px;
    padding: 10px 0;
    border-top: 1px solid #000000;
    border-bottom: 1px solid #000000;
  }
  .contact-left, .contact-right {
    line-height: 1.7;
  }
  .contact-right {
    text-align: right;
  }
  .contact-left p, .contact-right p {
    margin: 2px 0;
  }
  .quotation-title {
    font-size: 18px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 2px;
    text-align: center;
    border-bottom: 2px solid #000000;
    padding-bottom: 10px;
    margin-bottom: 20px;
    font-family: "Spectral", Georgia, serif;
  }
  .details-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    font-size: 12px;
    margin-bottom: 20px;
  }
  .detail-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 10px;
  }
  .detail-label {
    font-weight: 700;
    white-space: nowrap;
    min-width: 80px;
    color: #000000;
  }
  .detail-value {
    border-bottom: 2px solid #000000;
    flex: 1;
    padding-bottom: 4px;
    min-height: 20px;
  }
  .details-right {
    text-align: right;
  }
  .details-right .detail-row {
    justify-content: flex-end;
  }
  .details-right .detail-label {
    min-width: 100px;
  }
  .items-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 20px;
    font-size: 11px;
    page-break-inside: auto;
    border: 2px solid #000000;
  }
  .items-table th,
  .items-table td {
    border: 1px solid #000000;
    padding: 8px;
    vertical-align: top;
  }
  .items-table th {
    background: #000000;
    color: #FFFFFF;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    font-size: 10px;
    font-family: "Spectral", Georgia, serif;
    border: 1px solid #000000;
  }
  .items-table .col-no { width: 45px; text-align: center; }
  .items-table .col-item { width: auto; }
  .items-table .col-category { width: 120px; }
  .items-table .col-price { width: 100px; text-align: right; }
  .items-table tbody tr:nth-child(even) td {
    background: var(--surface, #F5F5F5);
  }
  .items-table tbody tr:hover td {
    background: var(--surface-2, #EDEDED);
  }
  .section-caption-row th,
  .items-table .section-caption {
    background: #FFFFFF;
    color: #000000;
    text-align: left;
    font-size: 11px;
    letter-spacing: 1px;
    padding: 7px 8px;
    border-bottom: 2px solid #000000;
    page-break-after: avoid;
    break-after: avoid;
  }
  .section-total-row td {
    background: var(--surface-2, #F2F2F2);
    font-weight: 700;
    font-size: 10px;
    padding: 7px 8px;
  }
  .section-total-label {
    text-align: right;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .section-total-row .col-price {
    text-align: right;
    white-space: nowrap;
  }
  .quotation-sections {
    display: block;
  }
  .section-pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 5mm;
    align-items: start;
  }
  .section-pair .items-table {
    font-size: 10px;
  }
  .section-pair .items-table th,
  .section-pair .items-table td {
    padding: 6px 5px;
  }
  .section-pair .items-table .col-no { width: 28px; }
  .section-pair .items-table .col-category { width: 64px; }
  .section-pair .items-table .col-price { width: 64px; }
  @media screen and (max-width: 640px) {
    .section-pair {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .item-name {
    font-weight: 600;
  }
  .item-specs {
    margin: 2px 0 0 0;
    padding-left: 14px;
    font-size: 10px;
    list-style: disc;
  }
  .item-specs li {
    line-height: 1.3;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .spec-price {
    color: var(--danger-text, #A61B1B);
  }
  .empty-state {
    text-align: center;
    color: var(--text-faint, #666666);
    padding: 40px 20px;
    border: 2px dashed #000000;
    font-style: italic;
    border-radius: 0;
  }
  .totals-block {
    margin-top: 8px;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .totals-summary {
    border: 2px solid #000000;
    margin-bottom: 26px;
  }
  .totals-summary-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding: 8px 12px;
    font-size: 12px;
    font-weight: 700;
  }
  .totals-summary-row + .totals-summary-row {
    border-top: 1px solid #000000;
  }
  .totals-summary-row.grand {
    background: var(--surface-2, #F2F2F2);
    font-size: 14px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .totals-summary-row.grand span:last-child {
    letter-spacing: 0;
    white-space: nowrap;
  }
  .signatures {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 40px;
    padding-top: 20px;
    border-top: 2px solid #000000;
  }
  .sig-block {
    width: 160px;
    text-align: center;
    font-size: 11px;
  }
  .sig-line {
    border-top: 2px dotted #000000;
    padding-top: 10px;
    margin-bottom: 8px;
    min-height: 50px;
  }
  .sig-label {
    font-weight: 700;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #000000;
  }
  .sig-center {
    flex: 1;
    text-align: center;
    padding: 0 20px;
  }
  .no-print {
    display: block;
  }
`

function ItemSpecifications({ specifications }: { specifications?: QuotationSpecification[] }) {
  if (!specifications || specifications.length === 0) return null
  return (
    <ul className="item-specs">
      {specifications.map((spec, index) => (
        <li key={index}>
          {spec.specification}
          <span className="spec-price"> — LKR {spec.unit_price.toFixed(2)}</span>
        </li>
      ))}
    </ul>
  )
}

function ItemRow({ item, number }: { item: QuotationLineItem; number: number }) {
  return (
    <tr className="avoid-break">
      <td className="col-no">{number}.</td>
      <td className="col-item">
        <div className="item-name">{item.item_name}</div>
        <ItemSpecifications specifications={item.specifications} />
      </td>
      <td className="col-category">{item.category || 'General'}</td>
      <td className="col-price">{item.unit_price.toFixed(2)}</td>
    </tr>
  )
}

function ItemsTableHead() {
  return (
    <thead>
      <tr>
        <th className="col-no">No.</th>
        <th className="col-item">Description of Item</th>
        <th className="col-category">Category</th>
        <th className="col-price">Unit Price (LKR)</th>
      </tr>
    </thead>
  )
}

function EmptyItemsTable() {
  return (
    <table className="items-table">
      <ItemsTableHead />
      <tbody>
        <tr>
          <td colSpan={4} className="empty-state">No items in this quotation</td>
        </tr>
      </tbody>
    </table>
  )
}

function ShopItemsTable({ items }: { items: QuotationLineItem[] }) {
  return (
    <table className="items-table shop-items-table">
      <ItemsTableHead />
      <tbody>
        {items.length > 0 ? (
          items.map((item, index) => (
            <ItemRow key={item.id ?? index} item={item} number={index + 1} />
          ))
        ) : (
          <tr>
            <td colSpan={4} className="empty-state">No items in this quotation</td>
          </tr>
        )}
      </tbody>
    </table>
  )
}

function SectionTable({ section }: { section: QuotationSectionGroup }) {
  return (
    <table className="items-table section-table">
      <thead>
        <tr className="section-caption-row">
          <th colSpan={4} className="section-caption">{section.title}</th>
        </tr>
        <tr>
          <th className="col-no">No.</th>
          <th className="col-item">Description of Item</th>
          <th className="col-category">Category</th>
          <th className="col-price">Unit Price (LKR)</th>
        </tr>
      </thead>
      <tbody>
        {section.items.map((item, index) => (
          <ItemRow key={item.id ?? index} item={item} number={index + 1} />
        ))}
      </tbody>
      <tfoot>
        <tr className="section-total-row">
          <td colSpan={3} className="section-total-label">
            {section.title} subtotal · {section.itemCount} {section.itemCount === 1 ? 'item' : 'items'}
          </td>
          <td className="col-price">{section.subtotal.toFixed(2)}</td>
        </tr>
      </tfoot>
    </table>
  )
}

function QuotationHeader({ quotation }: { quotation: Quotation }) {
  return (
    <>
      <div className="header-row">
        <div className="logo-section">
          <img src="/icon.png" alt="Love Laundry Logo" className="logo-img" />
        </div>
        <div className="company-info">
          <h1 className="company-name">{COMPANY.name}</h1>
          <h2 className="company-tagline">{COMPANY.tagline}</h2>
        </div>
        <div className="reg-no">Reg. No: {COMPANY.registrationNo}</div>
      </div>

      <div className="services-row">
        <span className="service-item"><span className="service-dot" /> Dry Cleaning</span>
        <span className="service-item"><span className="service-dot" /> Free Pickup & Delivery</span>
        <span className="service-item"><span className="service-dot" /> Wash & Pressed</span>
        <span className="service-item"><span className="service-dot" /> Wash & Fold</span>
        <span className="service-item"><span className="service-dot" /> Laundered Pressed</span>
      </div>

      <div className="contact-row">
        <div className="contact-left">
          <p>Tel: {COMPANY.phone.primary} / {COMPANY.phone.secondary}</p>
          <p>Email: {COMPANY.email}</p>
        </div>
        <div className="contact-right">
          <p>{COMPANY.address.line1}</p>
          <p>{COMPANY.address.line2}</p>
        </div>
      </div>

      <div>
        <h3 className="quotation-title">QUOTATION</h3>
        <div className="details-grid">
          <div>
            <div className="detail-row">
              <span className="detail-label">Client:</span>
              <span className="detail-value">{quotation.client_name}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Title:</span>
              <span className="detail-value">{quotation.quotation_title || 'General Price List'}</span>
            </div>
          </div>
          <div className="details-right">
            <div className="detail-row">
              <span className="detail-label">Date:</span>
              <span className="detail-value">{formatCalendarDate(quotation.created_at)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Quotation #:</span>
              <span className="detail-value">{quotation.id}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export const QuotationPrintTemplate = React.forwardRef<HTMLDivElement, QuotationPrintTemplateProps>(
  ({ quotation }, ref) => {
    const items = quotation.line_items ?? []
    const isHotel = quotation.tag === 'hotel'
    const sections = isHotel ? groupQuotationItems(items) : []
    const sectionRows = pairQuotationSections(sections)
    const grandTotal = sumItemPrices(items)

    return (
      <div
        ref={ref}
        className="quotation-print-page"
        style={{
          fontFamily: '"Spectral", Georgia, serif',
          color: 'var(--ll-black, #000000)',
        }}
      >
        <style dangerouslySetInnerHTML={{ __html: printStyles }} />

        <div className="quotation-sheet">
          <div className="page-border" aria-hidden="true" />

          <QuotationHeader quotation={quotation} />

          {isHotel ? (
            sections.length === 0 ? (
              <EmptyItemsTable />
            ) : (
              <div className="quotation-sections">
                {sectionRows.map((row) =>
                  row.length === 2 ? (
                    <div className="section-pair" key={`${row[0].id}+${row[1].id}`}>
                      <SectionTable section={row[0]} />
                      <SectionTable section={row[1]} />
                    </div>
                  ) : (
                    <SectionTable key={row[0].id} section={row[0]} />
                  ),
                )}
              </div>
            )
          ) : (
            <ShopItemsTable items={items} />
          )}

          <div className="totals-block avoid-break">
            <div className="totals-summary">
              <div className="totals-summary-row grand">
                <span>Grand Total</span>
                <span>LKR {grandTotal.toFixed(2)}</span>
              </div>
              <div className="totals-summary-row">
                <span>Total Items</span>
                <span>{items.length}</span>
              </div>
            </div>

            <div className="signatures">
              <div className="sig-block">
                <div className="sig-line" />
                <div className="sig-label">Prepared By</div>
              </div>
              <div className="sig-block sig-center">
                <p style={{ fontWeight: 700, margin: '0 0 4px 0', fontSize: '13px' }}>{COMPANY.name}</p>
                <p style={{ fontSize: '10px', margin: 0 }}>{COMPANY.address.line1}</p>
                <p style={{ fontSize: '10px', margin: 0 }}>{COMPANY.address.line2}</p>
                <p style={{ fontSize: '10px', margin: '6px 0 0 0' }}>Tel: {COMPANY.phone.primary}</p>
              </div>
              <div className="sig-block">
                <div className="sig-line" />
                <div className="sig-label">Authorized Signature</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  },
)

QuotationPrintTemplate.displayName = 'QuotationPrintTemplate'
