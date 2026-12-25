'use client';

import { useContext, useState, useEffect } from 'react'
import './PlaceOrder.css'
import { StoreContext } from '../../context/storeContext.js';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { useQuote } from '../../utils/useQuote';
import { rupees } from '../../utils/money';
import { loadRazorpay } from '../../utils/razorpay';

const PlaceOrder = () => {
    const { cartItems, food_list, url, token, authReady, signOut, setShowLogin, checkout, finishCheckout } = useContext(StoreContext);
    const { items, quote, error: quoteError, busy } = useQuote();
    const router = useRouter();

    const [paymentMethod, setPaymentMethod] = useState('COD');
    const [isProcessing, setIsProcessing] = useState(false);
    const [placed, setPlaced] = useState(false);
    const [showLoginPrompt, setShowLoginPrompt] = useState(false);

    const [data, setData] = useState({
        firstName: "",
        lastName: "",
        email: "",
        street: "",
        city: "",
        state: "",
        zipCode: "",
        country: "",
        phone: ""
    });

    useEffect(() => {
        // Chosen on the cart page
        const method = localStorage.getItem('paymentMethod');
        if (method) {
            setPaymentMethod(method);
        }
    }, []);

    const handleOrderError = (message) => {
        if (/log in|not authorized|invalid token|session expired/i.test(message || '')) {
            setShowLoginPrompt(true);
        } else {
            toast.error(message || 'Could not place the order. Please try again.');
        }
    };

    // The cart is saved in the account and comes back after signing in
    const handleReLogin = () => {
        signOut();
        setShowLogin(true);
        router.push('/cart');
    };

    const showConfirmation = (orderId) => {
        setPlaced(true);
        localStorage.removeItem('paymentMethod');
        finishCheckout();
        router.replace(`/order/${orderId}/confirmed`);
    };

    const onChangeHandler = (e) => {
        const name = e.target.name;
        const value = e.target.value;
        setData((prevData) => ({ ...prevData, [name]: value }));
    };

    const payOnline = async (body, headers) => {
        await loadRazorpay();
        const { data: started } = await axios.post(`${url}/api/order/create-razorpay`, body, { headers });
        if (!started.success) {
            handleOrderError(started.message);
            setIsProcessing(false);
            return;
        }

        const { order, orderId, key } = started;
        new window.Razorpay({
            key,
            amount: order.amount,
            currency: order.currency,
            name: 'The Coterie House',
            description: `Order #${orderId.slice(-8).toUpperCase()}`,
            order_id: order.id,
            handler: async (payment) => {
                try {
                    const { data: result } = await axios.post(`${url}/api/order/verify-razorpay`, payment);
                    if (result.success) return showConfirmation(result.orderId);
                    toast.error(result.message, { autoClose: false });
                } catch {
                    toast.error(`We could not confirm your payment. Please contact us with payment ID ${payment.razorpay_payment_id}.`, { autoClose: false });
                }
                setIsProcessing(false);
            },
            prefill: { name: `${data.firstName} ${data.lastName}`, email: data.email, contact: data.phone },
            theme: { color: '#861919' },
            modal: {
                ondismiss: () => {
                    setIsProcessing(false);
                    toast.info('Payment was cancelled. Your cart is still here.');
                }
            }
        }).open();
    };

    const placeOrder = async (e) => {
        e.preventDefault();
        setIsProcessing(true);
        // The server works out the price from the menu, the coupon and the points
        const body = { address: data, items, paymentMethod, ...checkout };
        const headers = { token };
        try {
            if (paymentMethod === 'COD') {
                const { data: result } = await axios.post(`${url}/api/order/place-cod`, body, { headers });
                if (result.success) return showConfirmation(result.orderId);
                handleOrderError(result.message);
                setIsProcessing(false);
            } else {
                await payOnline(body, headers);
            }
        } catch (error) {
            toast.error(error.response || !error.message ? 'Something went wrong. Please try again.' : error.message);
            setIsProcessing(false);
        }
    };

    // Nothing to check out: back to the cart
    const cartIsEmpty = !Object.values(cartItems).some((quantity) => quantity > 0);
    useEffect(() => {
        if (authReady && !placed && !showLoginPrompt && (!token || cartIsEmpty)) router.replace('/cart');
    }, [authReady, placed, showLoginPrompt, token, cartIsEmpty, router]);

    const getPaymentMethodLabel = () => {
        switch (paymentMethod) {
            case 'COD': return 'Cash on Delivery';
            case 'UPI': return 'UPI Payment';
            case 'CARD': return 'Credit/Debit Card';
            default: return 'Online Payment';
        }
    };

    if (!authReady || placed) return <div className="page-loading" aria-busy="true" />;

    return (
        <div className="place-order-page">
            {/* Login Required Modal */}
            {showLoginPrompt && (
                <div className="login-prompt-overlay">
                    <div className="login-prompt-modal">
                        <div className="login-prompt-icon">
                            <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#861919" strokeWidth="2">
                                <circle cx="12" cy="12" r="10"/>
                                <line x1="12" y1="8" x2="12" y2="12"/>
                                <line x1="12" y1="16" x2="12.01" y2="16"/>
                            </svg>
                        </div>
                        <h2>Session Expired</h2>
                        <p>Your login session has expired. Please log in again to continue with your order.</p>
                        <p className="note">Don't worry, your cart items are saved!</p>
                        <button onClick={handleReLogin} className="relogin-btn">
                            Log In Again
                        </button>
                    </div>
                </div>
            )}

            <form onSubmit={placeOrder} className='place-order'>
                <div className="place-order-left">
                    <div className="section-card">
                        <div className="section-header">
                            <div className="section-icon">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                                    <circle cx="12" cy="10" r="3"/>
                                </svg>
                            </div>
                            <h2>Delivery Information</h2>
                        </div>
                        
                        <div className="form-grid">
                            <div className="multi-fields">
                                <div className="input-group">
                                    <label>First Name</label>
                                    <input required type="text" placeholder='John' onChange={onChangeHandler} value={data.firstName} name="firstName" />
                                </div>
                                <div className="input-group">
                                    <label>Last Name</label>
                                    <input required type="text" placeholder='Doe' onChange={onChangeHandler} value={data.lastName} name="lastName" />
                                </div>
                            </div>
                            
                            <div className="input-group full-width">
                                <label>Email Address</label>
                                <input required type="email" placeholder='john@example.com' onChange={onChangeHandler} value={data.email} name="email"/>
                            </div>
                            
                            <div className="input-group full-width">
                                <label>Street Address</label>
                                <input required type="text" placeholder='123 Main Street, Apartment 4B' onChange={onChangeHandler} value={data.street} name="street"/>
                            </div>
                            
                            <div className="multi-fields">
                                <div className="input-group">
                                    <label>City</label>
                                    <input required type="text" placeholder='Mumbai' onChange={onChangeHandler} value={data.city} name="city"/>
                                </div>
                                <div className="input-group">
                                    <label>State</label>
                                    <input required type="text" placeholder='Maharashtra' onChange={onChangeHandler} value={data.state} name="state" />
                                </div>
                            </div>
                            
                            <div className="multi-fields">
                                <div className="input-group">
                                    <label>PIN Code</label>
                                    <input required type="text" placeholder='400001' onChange={onChangeHandler} value={data.zipCode} name="zipCode"/>
                                </div>
                                <div className="input-group">
                                    <label>Country</label>
                                    <input required type="text" placeholder='India' onChange={onChangeHandler} value={data.country} name="country" />
                                </div>
                            </div>
                            
                            <div className="input-group full-width">
                                <label>Phone Number</label>
                                <input required type="tel" placeholder='9876543210' onChange={onChangeHandler} value={data.phone} name="phone" maxLength={10} />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="place-order-right">
                    {/* Payment Method Display */}
                    <div className="payment-method-card">
                        <div className="payment-method-header">
                            <h3>Payment Method</h3>
                            <button type="button" className="change-payment-btn" onClick={() => router.push('/cart')}>
                                Change
                            </button>
                        </div>
                        <div className="selected-payment">
                            <div className={`payment-icon ${paymentMethod.toLowerCase()}`}>
                                {paymentMethod === 'COD' && (
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/>
                                        <line x1="1" y1="10" x2="23" y2="10"/>
                                    </svg>
                                )}
                                {paymentMethod === 'UPI' && (
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                                        <path d="M8 21h8M12 17v4"/>
                                    </svg>
                                )}
                                {paymentMethod === 'CARD' && (
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/>
                                        <line x1="1" y1="10" x2="23" y2="10"/>
                                    </svg>
                                )}
                            </div>
                            <div className="payment-details">
                                <span className="payment-name">{getPaymentMethodLabel()}</span>
                                {paymentMethod === 'COD' && <span className="payment-note">Pay when order arrives</span>}
                                {paymentMethod === 'UPI' && <span className="payment-note">Pay via GPay, PhonePe, Paytm</span>}
                                {paymentMethod === 'CARD' && <span className="payment-note">Secure payment via Razorpay</span>}
                            </div>
                        </div>
                    </div>

                    {/* Cart Summary */}
                    <div className='cart-total-card'>
                        <h3>Order Summary</h3>
                        
                        <div className="order-items-preview">
                            {food_list.map((item, index) => {
                                if (cartItems[item._id] > 0) {
                                    return (
                                        <div key={index} className="preview-item">
                                            <span className="item-qty">{cartItems[item._id]}x</span>
                                            <span className="item-name">{item.name}</span>
                                            <span className="item-price">{rupees(item.price * cartItems[item._id])}</span>
                                        </div>
                                    );
                                }
                                return null;
                            })}
                        </div>

                        <div className="cart-calculations">
                            {quote && (
                                <>
                                    <div className="calc-row">
                                        <span>Subtotal</span>
                                        <span>{rupees(quote.subtotal)}</span>
                                    </div>
                                    {quote.discount > 0 && (
                                        <div className="calc-row">
                                            <span>{quote.discountLabel}</span>
                                            <span>−{rupees(quote.discount)}</span>
                                        </div>
                                    )}
                                    {quote.pointsDiscount > 0 && (
                                        <div className="calc-row">
                                            <span>{quote.pointsRedeemed} points</span>
                                            <span>−{rupees(quote.pointsDiscount)}</span>
                                        </div>
                                    )}
                                    {quote.deliveryCharge > 0 && <div className="calc-row"><span>Delivery charge</span><span>{rupees(quote.deliveryCharge)}</span></div>}
                                    {quote.tax > 0 && <div className="calc-row"><span>GST{quote.taxIncluded && ' (included)'}</span><span>{rupees(quote.tax)}</span></div>}
                                    <div className="calc-row total">
                                        <span>Total</span>
                                        <span>{rupees(quote.total)}</span>
                                    </div>
                                </>
                            )}
                            {(quoteError || quote?.couponError) && <p role="alert">{quoteError || quote.couponError}</p>}
                        </div>

                        <button type='submit' className="place-order-btn" disabled={isProcessing || busy || !quote || Boolean(quote.couponError)}>
                            {isProcessing ? (
                                <>
                                    <span className="spinner"></span>
                                    Processing...
                                </>
                            ) : (
                                <>
                                    {paymentMethod === 'COD' ? 'Place Order' : 'Proceed to Pay'}
                                    <span className="btn-amount">{quote ? rupees(quote.total) : '…'}</span>
                                </>
                            )}
                        </button>
                    </div>

                    {/* Trust Indicators */}
                    <div className="trust-indicators">
                        <div className="trust-item">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                            </svg>
                            <span>100% Secure</span>
                        </div>
                        <div className="trust-item">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10"/>
                                <path d="M12 6v6l4 2"/>
                            </svg>
                            <span>Fast Delivery</span>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    )
}

export default PlaceOrder
