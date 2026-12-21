using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using AlRafaApi.Data;
using AlRafaApi.Models;

namespace AlRafaApi.Controllers;

public class CustomerUpsertRequest
{
    public string FullName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? DeliveryAddress { get; set; }
    public string? Notes { get; set; }
    public string? Source { get; set; }
    public string? LastOrderedItems { get; set; }
    public decimal? OrderAmount { get; set; }
    public int? TotalOrders { get; set; }
    public decimal? TotalSpent { get; set; }
    public bool IsOrder { get; set; } = false;
}

[ApiController]
[Route("api/[controller]")]
public class CustomersController : ControllerBase
{
    private readonly AppDbContext _context;

    public CustomersController(AppDbContext context)
    {
        _context = context;
    }

    // GET: api/customers
    [HttpGet]
    public async Task<ActionResult<object>> GetCustomers(
        [FromQuery] string? search,
        [FromQuery] string? source)
    {
        var query = _context.Customers.AsQueryable();

        if (!string.IsNullOrWhiteSpace(source) && !source.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var src = source.Trim().ToLower();
            query = query.Where(c => c.Source.ToLower() == src);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(c =>
                c.FullName.ToLower().Contains(s) ||
                (c.Phone != null && c.Phone.ToLower().Contains(s)) ||
                (c.Email != null && c.Email.ToLower().Contains(s)) ||
                (c.DeliveryAddress != null && c.DeliveryAddress.ToLower().Contains(s)) ||
                (c.Notes != null && c.Notes.ToLower().Contains(s)) ||
                c.Source.ToLower().Contains(s));
        }

        var items = await query
            .OrderByDescending(c => c.UpdatedAt)
            .ThenByDescending(c => c.Id)
            .ToListAsync();

        var totalCustomers = await _context.Customers.CountAsync();
        var totalOrders = await _context.Customers.SumAsync(c => (int?)c.TotalOrders) ?? 0;
        var totalRevenue = await _context.Customers.SumAsync(c => (decimal?)c.TotalSpent) ?? 0m;
        var repeatCustomers = await _context.Customers.CountAsync(c => c.TotalOrders > 1);

        return Ok(new
        {
            customers = items,
            summary = new
            {
                totalCustomers,
                totalOrders,
                totalRevenue,
                repeatCustomers
            }
        });
    }

    // GET: api/customers/5
    [HttpGet("{id}")]
    public async Task<ActionResult<Customer>> GetCustomer(int id)
    {
        var customer = await _context.Customers.FindAsync(id);
        if (customer == null)
            return NotFound(new { message = $"Customer #{id} not found." });

        return Ok(customer);
    }

    // POST: api/customers (used both by Storefront WhatsApp checkout/inquiry and Admin Add Customer)
    [HttpPost]
    public async Task<ActionResult<Customer>> CreateOrUpdateCustomer([FromBody] CustomerUpsertRequest request)
    {
        var name = (request.FullName ?? string.Empty).Trim();
        var phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();
        var email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLower();
        var address = string.IsNullOrWhiteSpace(request.DeliveryAddress) ? null : request.DeliveryAddress.Trim();

        if (string.IsNullOrWhiteSpace(name) && string.IsNullOrWhiteSpace(phone) && string.IsNullOrWhiteSpace(email))
        {
            return BadRequest(new { message = "Customer name, phone, or email is required." });
        }

        if (string.IsNullOrWhiteSpace(name))
        {
            name = !string.IsNullOrWhiteSpace(phone) ? $"Customer ({phone})" : $"Customer ({email})";
        }

        // Check if an existing customer matches by phone or email
        Customer? existing = null;
        if (!string.IsNullOrWhiteSpace(phone))
        {
            existing = await _context.Customers.FirstOrDefaultAsync(c => c.Phone == phone);
        }
        if (existing == null && !string.IsNullOrWhiteSpace(email))
        {
            existing = await _context.Customers.FirstOrDefaultAsync(c => c.Email != null && c.Email.ToLower() == email);
        }

        var now = DateTime.UtcNow;

        if (existing != null && request.IsOrder)
        {
            existing.FullName = name;
            if (!string.IsNullOrWhiteSpace(phone) && string.IsNullOrWhiteSpace(existing.Phone)) existing.Phone = phone;
            if (!string.IsNullOrWhiteSpace(address)) existing.DeliveryAddress = address;
            if (!string.IsNullOrWhiteSpace(request.Notes)) existing.Notes = request.Notes.Trim();
            if (!string.IsNullOrWhiteSpace(request.LastOrderedItems)) existing.LastOrderedItems = request.LastOrderedItems.Trim();
            if (!string.IsNullOrWhiteSpace(request.Source)) existing.Source = request.Source.Trim();
            existing.TotalOrders += 1;
            existing.TotalSpent += request.OrderAmount ?? 0m;
            existing.LastOrderAt = now;
            existing.UpdatedAt = now;

            if (!string.IsNullOrWhiteSpace(phone) && !string.IsNullOrWhiteSpace(email))
            {
                var matchingUser = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);
                if (matchingUser != null && string.IsNullOrWhiteSpace(matchingUser.Phone))
                {
                    matchingUser.Phone = phone.Length > 50 ? phone[..50] : phone;
                }
            }

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        var customer = new Customer
        {
            FullName = name,
            Phone = phone,
            Email = email,
            DeliveryAddress = address,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            Source = string.IsNullOrWhiteSpace(request.Source) ? (request.IsOrder ? "WhatsApp Checkout" : "Admin Added") : request.Source.Trim(),
            LastOrderedItems = string.IsNullOrWhiteSpace(request.LastOrderedItems) ? null : request.LastOrderedItems.Trim(),
            TotalOrders = request.IsOrder ? 1 : (request.TotalOrders ?? 0),
            TotalSpent = request.IsOrder ? (request.OrderAmount ?? 0m) : (request.TotalSpent ?? 0m),
            LastOrderAt = request.IsOrder ? now : null,
            CreatedAt = now,
            UpdatedAt = now
        };

        _context.Customers.Add(customer);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetCustomer), new { id = customer.Id }, customer);
    }

    // PUT: api/customers/5
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateCustomer(int id, [FromBody] CustomerUpsertRequest request)
    {
        var existing = await _context.Customers.FindAsync(id);
        if (existing == null)
            return NotFound(new { message = $"Customer #{id} not found." });

        var name = (request.FullName ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(name))
            return BadRequest(new { message = "Customer name is required." });

        existing.FullName = name;
        existing.Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();
        existing.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLower();
        existing.DeliveryAddress = string.IsNullOrWhiteSpace(request.DeliveryAddress) ? null : request.DeliveryAddress.Trim();
        existing.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        if (!string.IsNullOrWhiteSpace(request.Source)) existing.Source = request.Source.Trim();
        if (request.LastOrderedItems != null) existing.LastOrderedItems = string.IsNullOrWhiteSpace(request.LastOrderedItems) ? null : request.LastOrderedItems.Trim();
        if (request.TotalOrders.HasValue) existing.TotalOrders = Math.Max(0, request.TotalOrders.Value);
        if (request.TotalSpent.HasValue) existing.TotalSpent = Math.Max(0m, request.TotalSpent.Value);
        existing.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(existing);
    }

    // DELETE: api/customers/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteCustomer(int id)
    {
        var existing = await _context.Customers.FindAsync(id);
        if (existing == null)
            return NotFound(new { message = $"Customer #{id} not found." });

        _context.Customers.Remove(existing);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}
